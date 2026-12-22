import { positionsTable } from '@wae/db';
import { invalidReference } from '@wae/error';
import { isHandedOver } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { eq } from 'drizzle-orm';

/** An order with everything the rules of @wae/kernel read. */
export async function loadOrderFacts(tx: Tx, orderId: string) {
   const order = await tx.query.ordersTable.findFirst({
      where: { id: orderId },
      with: {
         channel: true,
         fulfillment: true,
         positions: { with: { returns: true } },
         payments: true,
         refunds: true,
         shipments: { with: { positions: true, trackingNumbers: true } },
         importFailure: true,
      },
   });

   if (!order) {
      throw invalidReference(`There is no order with such id: #${orderId}`);
   }

   return order;
}

export type OrderFacts = Awaited<ReturnType<typeof loadOrderFacts>>;

/** Finds the order a position belongs to, with everything the rules read. */
export async function orderOfPosition(tx: Tx, positionId: string) {
   const [position] = await tx
      .select({ orderId: positionsTable.orderId })
      .from(positionsTable)
      .where(eq(positionsTable.id, positionId));

   if (!position) {
      throw invalidReference(
         `There is no position with such id: #${positionId}`,
      );
   }

   return loadOrderFacts(tx, position.orderId);
}

/** Whether the buyer got, or is getting, something of the order. */
export const isOrderHandedOver = (order: OrderFacts) =>
   order.fulfillment !== null &&
   isHandedOver({ ...order, fulfillment: order.fulfillment });
