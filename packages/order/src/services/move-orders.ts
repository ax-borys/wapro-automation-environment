import { ordersTable, positionsTable } from '@wae/db';
import { businessRuleViolation } from '@wae/error';
import type { OrderMove } from '@wae/kernel';
import { ORDER_MOVES, isMoveDone, moveBlocker } from '@wae/kernel';
import type { Order } from '@wae/contract';
import type { Tx } from '@wae/db';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import type { OrderFacts } from './order-facts';
import { loadOrderFacts } from './order-facts';
import { settleOrder } from './settle-order';

const uniqueIds = (ids: Array<string>) => [...new Set(ids)];

/** Why the order can't make the move, e.g. "PENDING, SHIPPED". null = it can. */
function refusalOf(order: OrderFacts, move: OrderMove): string | null {
   const blocker = moveBlocker(order, move);

   switch (blocker) {
      case null:
         return null;
      case 'status':
         return order.status;
      case 'outdated':
         return `${order.status}, ${order.importFailure?.reason}`;
      case 'empty':
      case 'on-hold':
      case 'handed-over':
         return `${order.status}, ${order.fulfillment?.status}`;
   }
}

/**
 * The only place that changes an order's status by a move. Moves all the
 * orders or, when one can't make the move, throws before changing any. An order
 * that already made the move is left as it is, so repeating a call is safe.
 * Returns the ids of the orders it moved.
 */
async function moveOrders(
   tx: Tx,
   ids: Array<string>,
   move: OrderMove,
   changes: Pick<Partial<Order>, 'recordedAt' | 'cancelledAt' | 'cancelledBy'>,
): Promise<Array<string>> {
   const moving: Array<string> = [];
   const refusals: Array<string> = [];

   for (const id of uniqueIds(ids)) {
      const order = await loadOrderFacts(tx, id);

      if (isMoveDone(order.status, move)) {
         continue;
      }

      const refusal = refusalOf(order, move);

      if (refusal) {
         refusals.push(`${order.externalId} (${refusal})`);
      } else {
         moving.push(id);
      }
   }

   if (refusals.length) {
      throw businessRuleViolation(
         `Can't ${move} orders: ${refusals.join(', ')}.`,
      );
   }

   for (const id of moving) {
      await tx
         .update(ordersTable)
         .set({ status: ORDER_MOVES[move].to, ...changes })
         .where(eq(ordersTable.id, id));
      await settleOrder(tx, id);
   }

   return moving;
}

/** Also freezes what the buyer is charged for: later removals are refunds. */
export async function markRecorded(
   tx: Tx,
   ids: Array<string>,
): Promise<Array<string>> {
   const recorded = await moveOrders(tx, ids, 'record', {
      recordedAt: new Date(),
   });

   await tx
      .update(positionsTable)
      .set({
         chargedQuantity: sql`${positionsTable.quantity} - ${positionsTable.removedQuantity}`,
      })
      .where(inArray(positionsTable.orderId, recorded));

   return uniqueIds(ids);
}

/**
 * The channel's cancellations are dealt with, so none cancels the order again
 * after staff restore it. Returns the ids of the orders it cancelled now.
 */
export async function markCancelled(
   tx: Tx,
   ids: Array<string>,
   cancelledBy: NonNullable<Order['cancelledBy']>,
): Promise<Array<string>> {
   const cancelled = await moveOrders(tx, ids, 'cancel', {
      cancelledAt: new Date(),
      cancelledBy,
   });

   for (const column of ['buyerCancellation', 'sellerCancellation'] as const) {
      await tx
         .update(ordersTable)
         .set({ [column]: 'COUNTED' })
         .where(
            and(inArray(ordersTable.id, cancelled), isNotNull(ordersTable[column])),
         );
   }

   return cancelled;
}

/**
 * Keeps what became of the channel's cancellations, so the next import doesn't
 * cancel them again. Returns the ids of the orders it restored now.
 */
export function markPending(
   tx: Tx,
   ids: Array<string>,
): Promise<Array<string>> {
   return moveOrders(tx, ids, 'restore', {
      cancelledAt: null,
      cancelledBy: null,
   });
}
