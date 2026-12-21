import { ordersTable } from '@wae/db';
import { businessRuleViolation, invalidReference } from '@wae/error';
import type { OrderMove } from '@wae/kernel';
import { ORDER_MOVES } from '@wae/kernel';
import type { Order, Tx } from '@wae/types';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import * as v from 'valibot';

export const orderIdsInputSchema = v.pipe(
   v.array(v.pipe(v.string(), v.uuid())),
   v.nonEmpty(),
);

/** The dates each move sets or clears. */
const dates = {
   record: () => ({ recordedAt: new Date() }),
   cancel: () => ({ cancelledAt: new Date() }),
   restore: () => ({ cancelledAt: null }),
} satisfies Record<OrderMove, () => Partial<Order>>;

/**
 * The only place that changes an order's status. Moves all the orders or, when
 * one can't make the move, throws: the caller's transaction then rolls back.
 */
async function moveOrders(
   tx: Tx,
   input: Array<string>,
   move: OrderMove,
): Promise<Array<Order>> {
   const ids = [...new Set(input)];
   const { from, to } = ORDER_MOVES[move];

   // Checks and writes in one statement, so that of two simultaneous calls only
   // one can move an order. The conditions are those of canMoveOrder().
   const moved = await tx
      .update(ordersTable)
      .set({ status: to, ...dates[move]() })
      .where(
         and(
            inArray(ordersTable.id, ids),
            eq(ordersTable.status, from),
            move === 'record' ? isNull(ordersTable.attentionReason) : undefined,
         ),
      )
      .returning();

   if (moved.length === ids.length) {
      return moved;
   }

   const movedIds = new Set(moved.map((order) => order.id));
   const refusedIds = ids.filter((id) => !movedIds.has(id));
   const refused = await tx
      .select()
      .from(ordersTable)
      .where(inArray(ordersTable.id, refusedIds));

   const existingIds = new Set(refused.map((order) => order.id));
   const missingIds = refusedIds.filter((id) => !existingIds.has(id));

   if (missingIds.length) {
      throw invalidReference(`Orders don't exist: ${missingIds.join(', ')}.`);
   }

   throw businessRuleViolation(
      `Can't ${move} orders: ${refused
         .map(
            (order) =>
               `${order.externalId} (${[order.status, order.attentionReason]
                  .filter(Boolean)
                  .join(', ')})`,
         )
         .join(', ')}.`,
   );
}

/** Call it before creating the documents, in the same transaction. */
export const recordOrders = (tx: Tx, ids: Array<string>) =>
   moveOrders(tx, ids, 'record');

export const cancelOrders = (tx: Tx, ids: Array<string>) =>
   moveOrders(tx, ids, 'cancel');

/**
 * Puts cancelled orders back to pending. Keeps sourceCancelledAt, so the next
 * import doesn't cancel them again.
 */
export const restoreOrders = (tx: Tx, ids: Array<string>) =>
   moveOrders(tx, ids, 'restore');
