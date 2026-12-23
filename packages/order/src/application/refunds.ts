import { positionsTable, refundsTable } from '@wae/db';
import { businessRuleViolation, conflict } from '@wae/error';
import {
   refundProblem,
   refundableQuantity,
   refundedItemsLeft,
   refundedItemsOf,
} from '@wae/kernel';
import type { Tx } from '@wae/db';
import type { Refund } from '@wae/contract';
import { countSchema, idSchema } from '@wae/contract';
import { formatGrosze } from '@wae/lib';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import { requestPush } from '../services/request-push';
import { settleOrder } from '../services/settle-order';

/** Two equal refunds can both be real, so only the id tells a repeat. */
const newRefundSchema = v.object({
   /** The new refund's id, made by the caller. */
   id: idSchema,
   /** An item or a delivery. null = compensation. */
   positionId: v.nullable(idSchema),
   /** In grosze. */
   amount: countSchema,
   /**
    * How many more items are refunded. Needed for an item, ignored otherwise.
    * 0 = another part of the price of items that are refunded already.
    */
   quantity: v.optional(v.pipe(v.number(), v.integer(), v.minValue(0))),
});

type NewRefund = v.InferOutput<typeof newRefundSchema>;

type RefundData = Pick<
   Refund,
   'orderId' | 'positionId' | 'quantity' | 'amount'
>;

/** How the saved refund differs from the one sent again, or null. */
function differenceOf(saved: RefundData, sent: RefundData): string | null {
   if (saved.orderId !== sent.orderId) {
      return 'for another order';
   }

   if (saved.positionId !== sent.positionId) {
      return 'for another position';
   }

   if (saved.quantity !== sent.quantity) {
      return `for another number of items: ${saved.quantity}, not ${sent.quantity}`;
   }

   return saved.amount === sent.amount
      ? null
      : `with ${formatGrosze(saved.amount)}, not ${formatGrosze(sent.amount)}`;
}

async function saveRefund(
   tx: Tx,
   orderId: string,
   input: NewRefund,
   createdAt: Date,
): Promise<void> {
   const [saved] = await tx
      .select()
      .from(refundsTable)
      .where(eq(refundsTable.id, input.id));

   const order = await loadOrderFacts(tx, orderId);
   const position = order.positions.find((p) => p.id === input.positionId);
   const quantity =
      position?.kind === 'PRODUCT' ? (input.quantity ?? null) : null;

   if (saved) {
      const difference = differenceOf(saved, { ...input, orderId, quantity });

      if (difference) {
         throw conflict(`This refund is already saved ${difference}.`);
      }

      return;
   }

   const problem = refundProblem(order, input);

   if (problem) {
      throw businessRuleViolation(`${problem}.`);
   }

   if (position?.kind === 'PRODUCT') {
      const refundable = refundableQuantity(order, position);

      if (quantity === null) {
         throw businessRuleViolation('Say how many items are refunded.');
      }

      if (quantity > refundable) {
         throw businessRuleViolation(
            `At most ${refundable} items of this position can be refunded.`,
         );
      }

      const most =
         quantity * position.unitPrice + refundedItemsLeft(order, position);

      if (input.amount > most) {
         throw businessRuleViolation(
            'The amount is higher than the price of the refunded items.',
         );
      }
   }

   await tx.insert(refundsTable).values({
      id: input.id,
      orderId,
      positionId: input.positionId,
      quantity,
      amount: input.amount,
      createdAt,
   });

   if (position && quantity !== null) {
      await tx
         .update(positionsTable)
         .set(refundedItemsOf(order, position, quantity))
         .where(eq(positionsTable.id, position.id));
   }
}

export const refundOrderInputSchema = v.object({
   orderId: idSchema,
   refunds: v.pipe(
      v.array(newRefundSchema),
      v.nonEmpty('Choose what to refund.'),
   ),
});

/**
 * Gives money back for a recorded order: e.g. each removed item and the
 * delivery. Refunded items that were handed over are recorded as returned
 * (staff can lower that); items that weren't are removed (staff can restore
 * them). Items staff recorded
 * as returned earlier aren't returned twice. Refunds saved together have the
 * same createdAt. Repeating a refund with the same id changes nothing. The
 * channel has to be told when that changes the shipping status, e.g. when
 * nothing is left to send.
 */
export async function refundOrder(
   tx: Tx,
   { orderId, refunds }: v.InferOutput<typeof refundOrderInputSchema>,
): Promise<Array<string>> {
   const now = new Date();
   const before = await loadOrderFacts(tx, orderId);

   for (const refund of refunds) {
      await saveRefund(tx, orderId, refund, now);
   }

   await settleOrder(tx, orderId);

   const { fulfillment } = await loadOrderFacts(tx, orderId);

   if (fulfillment?.status !== before.fulfillment?.status) {
      await requestPush(tx, [orderId]);
   }

   return [orderId];
}
