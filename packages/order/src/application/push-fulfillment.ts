import { fulfillmentsTable, ordersTable } from '@wae/db';
import type { FulfillmentPush } from '@wae/contract';
import { isBeforeShipping } from '@wae/kernel';
import type { Tx } from '@wae/db';
import { idSchema, pushedFulfillmentsSchema } from '@wae/contract';
import { and, eq, isNotNull } from 'drizzle-orm';
import * as v from 'valibot';
import type { OrderFacts } from '../services/order-facts';
import { loadOrderFacts } from '../services/order-facts';

function pushOf(order: OrderFacts): FulfillmentPush {
   const shipping = order.fulfillment?.status;
   const numbers = order.shipments
      .flatMap((s) => s.trackingNumbers)
      .filter((n) => n.source === 'CHANNEL');

   return {
      externalId: order.externalId,
      status:
         order.status === 'CANCELLED' && order.cancelledBy === 'STAFF'
            ? 'CANCELLED'
            : shipping &&
                (isBeforeShipping(shipping) || shipping === 'SHIPPED')
              ? shipping
              : null,
      invalidTrackingNumbers: numbers
         .filter((n) => n.markedBy === 'STAFF')
         .map((n) => n.number),
      validTrackingNumbers: numbers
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

/** The adapter's answer is outside input: the API checks it with this. */
export const savePushedOrdersInputSchema = v.object({
   /** What ordersToPush returned. */
   sent: v.array(
      v.object({
         orderId: idSchema,
         pushNeededAt: v.date(),
         push: v.object({ externalId: v.string() }),
      }),
   ),
   ...pushedFulfillmentsSchema.entries,
});

/**
 * What the channel accepted becomes "last seen", so the next pull doesn't take
 * the old status back. An order is done when the channel accepted or refused
 * it, unless staff changed it again meanwhile. The others are sent next time.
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
   const refused = new Set(
      failures.filter((f) => !f.retryable).map((f) => f.externalId),
   );

   for (const { orderId, pushNeededAt, push } of sent) {
      const status = statuses.get(push.externalId);

      if (status === 'CANCELLED') {
         // Else the next pull would take our own cancellation for a new one,
         // and cancel an order staff restored meanwhile.
         await tx
            .update(ordersTable)
            .set({ sourceCancelledAt: new Date() })
            .where(eq(ordersTable.id, orderId));
      } else if (status && status !== 'SHIPPED') {
         await tx
            .update(fulfillmentsTable)
            .set({ channelStatus: status })
            .where(eq(fulfillmentsTable.orderId, orderId));
      }

      if (status !== undefined || refused.has(push.externalId)) {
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
