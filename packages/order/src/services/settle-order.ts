import { fulfillmentsTable, ordersTable, trackedOrdersTable } from '@wae/db';
import {
   isValidShipment,
   refundStatusOf,
   shippingStatusOf,
   trackingOf,
} from '@wae/kernel';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { and, eq } from 'drizzle-orm';
import type { OrderFacts } from './order-facts';
import { loadOrderFacts } from './order-facts';

/** The first date a status was reached, while it still holds. */
const dateWhile = (holds: boolean, date: Date | null, now: Date) =>
   holds ? (date ?? now) : null;

/** Applies the rules of tracked_orders to the order's row. */
async function saveTracking(tx: Tx, order: OrderFacts): Promise<void> {
   const tracking = trackingOf(order, order.channel);
   const isOwnRow = and(
      eq(trackedOrdersTable.channelId, order.channelId),
      eq(trackedOrdersTable.externalId, order.externalId),
   );

   if (!tracking.tracked) {
      await tx.delete(trackedOrdersTable).where(isOwnRow);
      return;
   }

   const [row] = await tx.select().from(trackedOrdersTable).where(isOwnRow);
   // A failed update may have seen a later date than our copy has.
   const sourceUpdatedAt =
      row && row.sourceUpdatedAt > order.sourceUpdatedAt
         ? row.sourceUpdatedAt
         : order.sourceUpdatedAt;
   const values = { orderId: order.id, sourceUpdatedAt, until: tracking.until };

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
 * Brings what is calculated up to date: the order status after refunds, the
 * shipping status with its dates, and the order's row in tracked_orders.
 * Every service that changes an order calls it last.
 */
export async function settleOrder(tx: Tx, orderId: string): Promise<void> {
   const order = await loadOrderFacts(tx, orderId);
   const status = refundStatusOf(order);
   const now = new Date();

   if (status !== order.status) {
      await tx
         .update(ordersTable)
         .set({ status })
         .where(eq(ordersTable.id, order.id));
   }

   let { fulfillment } = order;

   if (fulfillment) {
      const shipping = shippingStatusOf({ ...order, status, fulfillment });
      const settled = {
         status: shipping,
         shippedAt: dateWhile(
            order.shipments.some(isValidShipment),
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

   await saveTracking(tx, { ...order, status, fulfillment });
}
