import {
   fulfillmentsTable,
   ordersTable,
   positionsTable,
   trackedOrdersTable,
} from '@wae/db';
import {
   isRecorded,
   isSending,
   isTracked,
   orderTotalOf,
   refundStatusOf,
   removalOf,
   shippingStatusOf,
   trackingOf,
} from '@wae/kernel';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from './order-facts';
import { loadOrderFacts } from './order-facts';

/** The first date a status was reached, while it still holds. */
const dateWhile = (holds: boolean, date: Date | null, now: Date) =>
   holds ? (date ?? now) : null;

/** Applies the rules of tracked_orders to the order's row. */
async function saveTracking(
   tx: Tx,
   order: OrderFacts,
   now: Date,
): Promise<void> {
   const tracking = trackingOf(order, order.channel);
   const row = order.trackedOrder;

   if (!tracking.tracked && !row) {
      return;
   }

   // The row stays when tracking ends, with the date it ended at first.
   const endedAt = row && !isTracked(row, now) ? row.until : now;
   // A failed update may have seen a later date than our copy has.
   const sourceUpdatedAt =
      row && row.sourceUpdatedAt > order.sourceUpdatedAt
         ? row.sourceUpdatedAt
         : order.sourceUpdatedAt;
   const values = {
      orderId: order.id,
      sourceUpdatedAt,
      until: tracking.tracked ? tracking.until : endedAt,
   };

   if (row) {
      await tx
         .update(trackedOrdersTable)
         .set(values)
         .where(eq(trackedOrdersTable.id, row.id));
   } else {
      await tx.insert(trackedOrdersTable).values({
         id: newId(),
         ...values,
         channelId: order.channelId,
         externalId: order.externalId,
      });
   }
}

/**
 * Removes items once nothing holds them, and gives them back when something
 * does. The total of a recorded order is what was charged, so it stays.
 */
async function saveRemovedItems(
   tx: Tx,
   order: OrderFacts,
): Promise<OrderFacts> {
   const positions = order.positions.map((position) => ({
      ...position,
      ...removalOf(order, position),
   }));
   const changed = positions.filter(
      ({ removedQuantity, restoredQuantity }, i) =>
         removedQuantity !== order.positions[i].removedQuantity ||
         restoredQuantity !== order.positions[i].restoredQuantity,
   );

   for (const { id, removedQuantity, restoredQuantity } of changed) {
      await tx
         .update(positionsTable)
         .set({ removedQuantity, restoredQuantity })
         .where(eq(positionsTable.id, id));
   }

   const total = isRecorded(order.status)
      ? order.total
      : orderTotalOf(positions);

   if (total !== order.total) {
      await tx
         .update(ordersTable)
         .set({ total })
         .where(eq(ordersTable.id, order.id));
   }

   return { ...order, positions, total };
}

/**
 * Brings what is calculated up to date: the order status after refunds, the
 * removed items with the total, the shipping status with its dates, and the
 * order's row in tracked_orders. Every service that changes an order calls it
 * last.
 */
export async function settleOrder(tx: Tx, orderId: string): Promise<void> {
   const stored = await loadOrderFacts(tx, orderId);
   const status = refundStatusOf(stored);
   const order = await saveRemovedItems(tx, { ...stored, status });
   const now = new Date();

   if (status !== stored.status) {
      await tx
         .update(ordersTable)
         .set({ status })
         .where(eq(ordersTable.id, order.id));
   }

   let { fulfillment } = order;

   if (fulfillment) {
      const shipping = shippingStatusOf({ ...order, fulfillment });
      const settled = {
         status: shipping,
         shippedAt: dateWhile(
            order.shipments.some(isSending),
            fulfillment.shippedAt,
            now,
         ),
         returnedAt: dateWhile(
            shipping === 'RETURNED',
            fulfillment.returnedAt,
            now,
         ),
         cancelledAt: dateWhile(
            shipping === 'CANCELLED',
            fulfillment.cancelledAt,
            now,
         ),
      };

      // dateWhile() returns the stored date itself while it holds.
      const changed =
         settled.status !== fulfillment.status ||
         settled.shippedAt !== fulfillment.shippedAt ||
         settled.returnedAt !== fulfillment.returnedAt ||
         settled.cancelledAt !== fulfillment.cancelledAt;

      if (changed) {
         await tx
            .update(fulfillmentsTable)
            .set(settled)
            .where(eq(fulfillmentsTable.id, fulfillment.id));
      }

      fulfillment = { ...fulfillment, ...settled };
   }

   await saveTracking(tx, { ...order, fulfillment }, now);
}
