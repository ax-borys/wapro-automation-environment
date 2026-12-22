import { refundsTable, returnsTable } from '@wae/db';
import { businessRuleViolation, conflict } from '@wae/error';
import {
   isPositionHandedOver,
   refundProblem,
   refundableQuantity,
   returnableQuantity,
} from '@wae/kernel';
import type { Refund, Return } from '@wae/contract';
import type { Tx } from '@wae/db';
import { countSchema, idSchema } from '@wae/contract';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts, orderOfPosition } from '../services/order-facts';
import { settleOrder } from '../services/settle-order';
import { takeBackRefundedItems } from '../services/take-back-items';

/** Two equal refunds can both be real, so only the id tells a repeat. */
export const refundOrderInputSchema = v.object({
   /** The new refund's id, made by the caller. */
   id: idSchema,
   orderId: idSchema,
   /** An item or a delivery. null = compensation. */
   positionId: v.nullable(idSchema),
   /** In grosze. */
   amount: countSchema,
   /** How many items are refunded. Needed for an item, ignored otherwise. */
   quantity: v.optional(countSchema),
});

/**
 * Gives money back for a recorded order. Refunded items that were handed
 * over are recorded as returned (staff can undo that); items that weren't are
 * removed. Items staff recorded as returned earlier aren't returned twice.
 * Repeating it with the same id gives the saved refund.
 */
export async function refundOrder(
   tx: Tx,
   input: v.InferOutput<typeof refundOrderInputSchema>,
): Promise<Refund> {
   const [saved] = await tx
      .select()
      .from(refundsTable)
      .where(eq(refundsTable.id, input.id));

   if (saved) {
      if (
         saved.orderId !== input.orderId ||
         saved.positionId !== input.positionId ||
         saved.amount !== input.amount
      ) {
         throw conflict(`Refund #${input.id} exists with different data.`);
      }

      return saved;
   }

   const order = await loadOrderFacts(tx, input.orderId);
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

   const [refund] = await tx
      .insert(refundsTable)
      .values({
         id: input.id,
         orderId: order.id,
         positionId: input.positionId,
         amount: input.amount,
      })
      .returning();

   if (position?.kind === 'PRODUCT') {
      await takeBackRefundedItems(tx, order, position, {
         refundId: refund.id,
         quantity,
      });
   }

   await settleOrder(tx, order.id);

   return refund;
}

export const recordReturnInputSchema = v.object({
   /** The new return's id, made by the caller. */
   id: idSchema,
   positionId: idSchema,
   quantity: countSchema,
});

/**
 * Items that actually came back, whether or not they're refunded yet.
 * Repeating it with the same id gives the saved return.
 */
export async function recordReturn(
   tx: Tx,
   input: v.InferOutput<typeof recordReturnInputSchema>,
): Promise<Return> {
   const [existing] = await tx
      .select()
      .from(returnsTable)
      .where(eq(returnsTable.id, input.id));

   if (existing) {
      if (
         existing.positionId !== input.positionId ||
         existing.quantity !== input.quantity
      ) {
         throw conflict(`Return #${input.id} exists with different data.`);
      }

      return existing;
   }

   const order = await orderOfPosition(tx, input.positionId);
   const position = order.positions.find((p) => p.id === input.positionId);

   if (!position || position.kind !== 'PRODUCT') {
      throw businessRuleViolation('Only items can come back.');
   }

   if (!isPositionHandedOver(order, position.id)) {
      throw businessRuleViolation(
         'These items were never handed over, so they cannot come back.',
      );
   }

   const returnable = returnableQuantity(position);

   if (input.quantity > returnable) {
      throw businessRuleViolation(
         `At most ${returnable} more of these items can come back.`,
      );
   }

   const [saved] = await tx.insert(returnsTable).values(input).returning();

   await settleOrder(tx, order.id);

   return saved;
}

export const undoReturnInputSchema = v.object({ returnId: idSchema });

/**
 * E.g. a refund recorded items as returned that never came back. A return that
 * is already gone stays gone.
 */
export async function undoReturn(
   tx: Tx,
   input: v.InferOutput<typeof undoReturnInputSchema>,
): Promise<void> {
   const [deleted] = await tx
      .delete(returnsTable)
      .where(eq(returnsTable.id, input.returnId))
      .returning();

   if (!deleted) {
      return;
   }

   const order = await orderOfPosition(tx, deleted.positionId);

   await settleOrder(tx, order.id);
}
