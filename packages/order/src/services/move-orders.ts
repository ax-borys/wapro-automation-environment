import {
   fulfillmentsTable,
   importFailuresTable,
   ordersTable,
   positionsTable,
} from '@wae/db';
import { businessRuleViolation, invalidReference } from '@wae/error';
import type { OrderMove } from '@wae/kernel';
import {
   HANDED_OVER_STATUSES,
   ORDER_MOVES,
   UNRECORDABLE_SHIPPING,
   isMoveDone,
} from '@wae/kernel';
import type { Fulfillment, Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { and, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import { settleOrder } from './settle-order';

/** The failure of the order's last update, unless staff dismissed it. */
const isOpenFailure = and(
   eq(importFailuresTable.channelId, ordersTable.channelId),
   eq(importFailuresTable.externalId, ordersTable.externalId),
   isNull(importFailuresTable.dismissedAt),
);

/** Ids of orders whose shipping status is one of the given ones. */
const withShipping = (tx: Tx, statuses: Array<Fulfillment['status']>) =>
   tx
      .select({ id: fulfillmentsTable.orderId })
      .from(fulfillmentsTable)
      .where(inArray(fulfillmentsTable.status, statuses));

/** The conditions of canMoveOrder(), besides the status. */
const conditionsOf = (tx: Tx, move: OrderMove) => {
   switch (move) {
      case 'record':
         return [
            notInArray(
               ordersTable.id,
               tx
                  .select({ id: ordersTable.id })
                  .from(ordersTable)
                  .innerJoin(importFailuresTable, isOpenFailure),
            ),
            notInArray(
               ordersTable.id,
               withShipping(tx, [...UNRECORDABLE_SHIPPING]),
            ),
         ];
      case 'cancel':
         return [
            notInArray(
               ordersTable.id,
               withShipping(tx, [...HANDED_OVER_STATUSES]),
            ),
         ];
      case 'restore':
         return [];
   }
};

/** Says which orders couldn't make the move, and why. */
async function refusal(
   tx: Tx,
   ids: Array<string>,
   move: OrderMove,
): Promise<Error> {
   const refused = await tx
      .select({
         id: ordersTable.id,
         externalId: ordersTable.externalId,
         status: ordersTable.status,
         importFailure: importFailuresTable.reason,
         shipping: fulfillmentsTable.status,
      })
      .from(ordersTable)
      .leftJoin(
         fulfillmentsTable,
         eq(fulfillmentsTable.orderId, ordersTable.id),
      )
      .leftJoin(importFailuresTable, isOpenFailure)
      .where(inArray(ordersTable.id, ids));

   const existingIds = new Set(refused.map((order) => order.id));
   const missingIds = ids.filter((id) => !existingIds.has(id));

   if (missingIds.length) {
      return invalidReference(`Orders don't exist: ${missingIds.join(', ')}.`);
   }

   const blocking = new Set<string>([
      ...UNRECORDABLE_SHIPPING,
      ...HANDED_OVER_STATUSES,
   ]);
   const reasons = refused.map((order) => {
      const why = [
         order.status,
         order.importFailure,
         order.shipping && blocking.has(order.shipping) && order.shipping,
      ].filter(Boolean);

      return `${order.externalId} (${[...new Set(why)].join(', ')})`;
   });

   return businessRuleViolation(
      `Can't ${move} orders: ${reasons.join(', ')}.`,
   );
}

/**
 * The only place that changes an order's status by a move. Moves all the
 * orders or, when one can't make the move, throws: the caller's transaction
 * then rolls back. An order that already made the move is left as it is, so
 * repeating a call is safe. Returns all the orders.
 */
async function moveOrders(
   tx: Tx,
   input: Array<string>,
   move: OrderMove,
   changes: Pick<Partial<Order>, 'recordedAt' | 'cancelledAt' | 'cancelledBy'>,
): Promise<Array<Order>> {
   const ids = [...new Set(input)];
   const { from, to } = ORDER_MOVES[move];

   // Checks and writes in one statement, so that of two simultaneous calls only
   // one can move an order.
   const moved = await tx
      .update(ordersTable)
      .set({ status: to, ...changes })
      .where(
         and(
            inArray(ordersTable.id, ids),
            eq(ordersTable.status, from),
            ...conditionsOf(tx, move),
         ),
      )
      .returning();

   for (const { id } of moved) {
      await settleOrder(tx, id);
   }

   if (moved.length === ids.length) {
      return moved;
   }

   const movedIds = new Set(moved.map((order) => order.id));
   const rest = ids.filter((id) => !movedIds.has(id));
   const done = (
      await tx.select().from(ordersTable).where(inArray(ordersTable.id, rest))
   ).filter((order) => isMoveDone(order.status, move));

   if (done.length !== rest.length) {
      const doneIds = new Set(done.map((order) => order.id));

      throw await refusal(
         tx,
         rest.filter((id) => !doneIds.has(id)),
         move,
      );
   }

   return [...moved, ...done];
}

/** Also freezes what the buyer is charged for: later removals are refunds. */
export async function markRecorded(
   tx: Tx,
   ids: Array<string>,
): Promise<Array<Order>> {
   const recorded = await moveOrders(tx, ids, 'record', {
      recordedAt: new Date(),
   });

   await tx
      .update(positionsTable)
      .set({
         chargedQuantity: sql`${positionsTable.quantity} - ${positionsTable.removedQuantity}`,
      })
      .where(
         and(
            inArray(positionsTable.orderId, ids),
            // Orders that were recorded before keep theirs.
            isNull(positionsTable.chargedQuantity),
         ),
      );

   return recorded;
}

export const markCancelled = (
   tx: Tx,
   ids: Array<string>,
   cancelledBy: NonNullable<Order['cancelledBy']>,
) =>
   moveOrders(tx, ids, 'cancel', { cancelledAt: new Date(), cancelledBy });

/**
 * Keeps sourceCancelledAt, so the next import doesn't cancel them again.
 * Shipping falls back to PENDING, and last seen is forgotten, so the next pull
 * takes the channel's status again.
 */
export async function markPending(
   tx: Tx,
   ids: Array<string>,
): Promise<Array<Order>> {
   await tx
      .update(fulfillmentsTable)
      .set({ channelStatus: null })
      .where(
         and(
            inArray(fulfillmentsTable.orderId, ids),
            inArray(
               fulfillmentsTable.orderId,
               tx
                  .select({ id: ordersTable.id })
                  .from(ordersTable)
                  .where(eq(ordersTable.status, 'CANCELLED')),
            ),
         ),
      );

   return moveOrders(tx, ids, 'restore', {
      cancelledAt: null,
      cancelledBy: null,
   });
}
