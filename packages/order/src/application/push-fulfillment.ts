import { fulfillmentsTable } from '@wae/db';
import { CHANNEL_FULFILLMENT_STATUSES } from '@wae/contract';
import type {
   ChannelFulfillmentStatus,
   PushFulfillmentInput,
} from '@wae/contract';
import type { Tx } from '@wae/db';
import { idSchema, pushedFulfillmentSchema } from '@wae/contract';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import { loadOrderFacts } from '../services/order-facts';
import type { OrderIdInput } from '../utils/schemas';
import { orderIdInputSchema } from '../utils/schemas';

const isChannelStatus = (
   status: string | undefined,
): status is ChannelFulfillmentStatus =>
   CHANNEL_FULFILLMENT_STATUSES.some((s) => s === status);

export const fulfillmentPushOfInputSchema = orderIdInputSchema;

/**
 * What to send to the order's channel after staff changed its shipping. It's
 * WAE's whole view, not the last change, so sending it twice is harmless.
 * Send it after the transaction commits: WAE keeps its change either way.
 */
export async function fulfillmentPushOf(
   tx: Tx,
   { orderId }: OrderIdInput,
): Promise<PushFulfillmentInput> {
   const order = await loadOrderFacts(tx, orderId);
   const shipping = order.fulfillment?.status;
   const numbers = order.shipments
      .flatMap((s) => s.trackingNumbers)
      .filter((n) => n.source === 'CHANNEL');

   return {
      externalId: order.externalId,
      status:
         order.status === 'CANCELLED' && order.cancelledBy === 'STAFF'
            ? 'CANCELLED'
            : isChannelStatus(shipping)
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

/** The adapter's answer is outside input: the API checks it with this. */
export const savePushedFulfillmentInputSchema = v.object({
   orderId: idSchema,
   ...pushedFulfillmentSchema.entries,
});

/**
 * The channel's answer becomes "last seen", so the next pull doesn't take
 * the old status back. null = a status WAE doesn't follow: nothing changes.
 */
export async function savePushedFulfillment(
   tx: Tx,
   {
      orderId,
      status,
   }: v.InferOutput<typeof savePushedFulfillmentInputSchema>,
): Promise<void> {
   if (status === null) {
      return;
   }

   await tx
      .update(fulfillmentsTable)
      .set({ channelStatus: status })
      .where(eq(fulfillmentsTable.orderId, orderId));
}
