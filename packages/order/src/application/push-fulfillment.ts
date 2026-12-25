import { fulfillmentsTable, ordersTable, trackingNumbersTable } from '@wae/db';
import type { Fulfillment, FulfillmentPush } from '@wae/contract';
import { isBeforeShipping, isRecorded, itemsOf } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { idSchema, pushedFulfillmentsSchema } from '@wae/contract';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import * as v from 'valibot';
import type { OrderFacts } from '../services/order-facts';
import { loadOrderFacts } from '../services/order-facts';

/** null = nothing the channel should set. Part of the items is sent too. */
function statusToPush(order: OrderFacts): FulfillmentPush['status'] {
   const status: Fulfillment['status'] | undefined = order.fulfillment?.status;

   // Staff cancelled it, or refunded everything before it was sent.
   if (
      (order.status === 'CANCELLED' && order.cancelledBy === 'STAFF') ||
      (isRecorded(order.status) && status === 'CANCELLED')
   ) {
      return 'CANCELLED';
   }

   if (status === 'SHIPPED' || status === 'PARTIALLY_SHIPPED') {
      return 'SHIPPED';
   }

   return status && isBeforeShipping(status) ? status : null;
}

function pushOf(order: OrderFacts): FulfillmentPush {
   const numbers = order.shipments.flatMap((shipment) =>
      shipment.trackingNumbers.map((number) => ({ ...number, shipment })),
   );
   const onChannel = numbers.filter(
      (n) => n.source === 'CHANNEL' || n.onChannel,
   );

   return {
      externalId: order.externalId,
      status: statusToPush(order),
      newTrackingNumbers: numbers
         .filter((n) => !onChannel.includes(n) && n.markedAt === null)
         .map(({ number, carrier, shipment }) => ({
            number,
            carrier,
            positions: itemsOf(order, shipment).flatMap(
               ({ position: { externalId }, quantity }) =>
                  externalId && quantity ? [{ externalId, quantity }] : [],
            ),
         })),
      invalidTrackingNumbers: onChannel
         .filter((n) => n.markedBy === 'STAFF')
         .map((n) => n.number),
      validTrackingNumbers: onChannel
         .filter((n) => n.markedAt === null)
         .map((n) => n.number),
   };
}

export const ordersToPushInputSchema = v.object({ channelId: idSchema });

export type OrderToPush = {
   orderId: string;
   /** Give it back to savePushedOrders. */
   pushNeededAt: Date;
   push: FulfillmentPush;
};

/**
 * The channel's orders staff changed since it was last told, as they are now.
 * Read it right before sending: ten changes of one order are one push.
 */
export async function ordersToPush(
   tx: Tx,
   { channelId }: v.InferOutput<typeof ordersToPushInputSchema>,
): Promise<Array<OrderToPush>> {
   const rows = await tx
      .select({
         orderId: fulfillmentsTable.orderId,
         pushNeededAt: fulfillmentsTable.pushNeededAt,
      })
      .from(fulfillmentsTable)
      .innerJoin(ordersTable, eq(ordersTable.id, fulfillmentsTable.orderId))
      .where(
         and(
            eq(ordersTable.channelId, channelId),
            isNotNull(fulfillmentsTable.pushNeededAt),
         ),
      )
      .orderBy(fulfillmentsTable.pushNeededAt);
   const orders: Array<OrderToPush> = [];

   for (const { orderId, pushNeededAt } of rows) {
      if (pushNeededAt) {
         orders.push({
            orderId,
            pushNeededAt,
            push: pushOf(await loadOrderFacts(tx, orderId)),
         });
      }
   }

   return orders;
}

/** The channel has staff's numbers now. */
async function markAsSent(
   tx: Tx,
   orderId: string,
   numbers: Array<string>,
): Promise<void> {
   if (!numbers.length) {
      return;
   }

   const { shipments } = await loadOrderFacts(tx, orderId);

   await tx
      .update(trackingNumbersTable)
      .set({ onChannel: true })
      .where(
         and(
            inArray(
               trackingNumbersTable.shipmentId,
               shipments.map(({ id }) => id),
            ),
            inArray(trackingNumbersTable.number, numbers),
         ),
      );
}

/** The adapter's answer is outside input: the API checks it with this. */
export const savePushedOrdersInputSchema = v.object({
   /** What ordersToPush returned. */
   sent: v.array(
      v.object({
         orderId: idSchema,
         pushNeededAt: v.date(),
         push: v.object({
            externalId: v.string(),
            newTrackingNumbers: v.array(v.object({ number: v.string() })),
         }),
      }),
   ),
   ...pushedFulfillmentsSchema.entries,
});

/**
 * What the channel accepted becomes "last seen", so the next pull doesn't take
 * the old status back, or our own cancellation for a new one. An order is done
 * when the channel accepted or refused it and has all of staff's new numbers,
 * unless staff changed it again meanwhile. The others are sent next time.
 */
export async function savePushedOrders(
   tx: Tx,
   {
      sent,
      pushed,
      failures,
   }: v.InferOutput<typeof savePushedOrdersInputSchema>,
): Promise<void> {
   const statuses = new Map(pushed.map((p) => [p.externalId, p.status]));
   const added = new Map(
      pushed.map((p) => [p.externalId, p.addedTrackingNumbers]),
   );
   const refused = new Set(
      failures.filter((f) => !f.retryable).map((f) => f.externalId),
   );

   for (const { orderId, pushNeededAt, push } of sent) {
      const status = statuses.get(push.externalId);
      const addedNumbers = added.get(push.externalId) ?? [];
      const isAccepted =
         status !== undefined &&
         push.newTrackingNumbers.every((n) => addedNumbers.includes(n.number));

      await markAsSent(tx, orderId, addedNumbers);

      if (status && status !== 'SHIPPED') {
         await tx
            .update(fulfillmentsTable)
            .set({ channelStatus: status })
            .where(eq(fulfillmentsTable.orderId, orderId));
         // Ours was never new, and another status takes it back.
         await tx
            .update(ordersTable)
            .set({
               sellerCancellation: status === 'CANCELLED' ? 'COUNTED' : null,
            })
            .where(eq(ordersTable.id, orderId));
      }

      if (isAccepted || refused.has(push.externalId)) {
         await tx
            .update(fulfillmentsTable)
            .set({ pushNeededAt: null })
            .where(
               and(
                  eq(fulfillmentsTable.orderId, orderId),
                  eq(fulfillmentsTable.pushNeededAt, pushNeededAt),
               ),
            );
      }
   }
}
