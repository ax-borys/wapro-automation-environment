import { refundsTable } from '@wae/db';
import { businessRuleViolation, conflict } from '@wae/error';
import { refundProblem, refundableQuantity } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { countSchema, idSchema } from '@wae/contract';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import { settleOrder } from '../services/settle-order';
import { takeBackRefundedItems } from '../services/take-back-items';

/** Two equal refunds can both be real, so only the id tells a repeat. */
const newRefundSchema = v.object({
   /** The new refund's id, made by the caller. */
   id: idSchema,
   /** An item or a delivery. null = compensation. */
   positionId: v.nullable(idSchema),
   /** In grosze. */
   amount: countSchema,
   /** How many items are refunded. Needed for an item, ignored otherwise. */
   quantity: v.optional(countSchema),
});

type NewRefund = v.InferOutput<typeof newRefundSchema>;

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

   if (saved) {
      if (
         saved.orderId !== orderId ||
         saved.positionId !== input.positionId ||
         saved.amount !== input.amount
      ) {
         throw conflict(`Refund #${input.id} exists with different data.`);
      }

      return;
   }

   const order = await loadOrderFacts(tx, orderId);
   const problem = refundProblem(order, input);

   if (problem) {
      throw businessRuleViolation(`${problem}.`);
   }

   const position = order.positions.find((p) => p.id === input.positionId);
   const quantity = input.quantity ?? 0;

   if (position?.kind === 'PRODUCT' && quantity === 0) {
      throw businessRuleViolation('Say how many items are refunded.');
   }

   const refundable = position ? refundableQuantity(position) : 0;

   if (position && quantity > refundable) {
      throw businessRuleViolation(
         `At most ${refundable} items of this position can be refunded.`,
      );
   }

   if (
      position?.kind === 'PRODUCT' &&
      input.amount > quantity * position.unitPrice
   ) {
      throw businessRuleViolation(
         'The amount is higher than the price of the refunded items.',
      );
   }

   await tx.insert(refundsTable).values({
      id: input.id,
      orderId,
      positionId: input.positionId,
      amount: input.amount,
      createdAt,
   });

   if (position?.kind === 'PRODUCT') {
      await takeBackRefundedItems(tx, order, position, quantity);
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
 * (staff can lower that); items that weren't are removed. Items staff recorded
 * as returned earlier aren't returned twice. Refunds saved together have the
 * same createdAt. Repeating a refund with the same id changes nothing.
 */
export async function refundOrder(
   tx: Tx,
   { orderId, refunds }: v.InferOutput<typeof refundOrderInputSchema>,
): Promise<Array<string>> {
   const now = new Date();

   for (const refund of refunds) {
      await saveRefund(tx, orderId, refund, now);
   }

   await settleOrder(tx, orderId);

   return [orderId];
}
