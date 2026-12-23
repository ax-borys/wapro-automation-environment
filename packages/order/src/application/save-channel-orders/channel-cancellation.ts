import { fulfillmentsTable, ordersTable, positionsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import type { RecordedChannelOrder } from '@wae/contract';
import { canChannelRestore, isHandedOver, isRecorded } from '@wae/kernel';
import { and, eq } from 'drizzle-orm';
import type { OrderFacts } from '../../services/order-facts';
import { markCancelled, markPending } from '../../services/move-orders';

type Incoming = Pick<
   RecordedChannelOrder,
   'cancelledAt' | 'fulfillmentStatus'
>;

/** Remembers what the channel shows now, so that it counts once. */
async function remember(
   tx: Tx,
   order: OrderFacts,
   sourceCancelledAt: Date | null,
   isCancelledBySeller: boolean,
): Promise<void> {
   await tx
      .update(ordersTable)
      .set({ sourceCancelledAt })
      .where(eq(ordersTable.id, order.id));

   if (
      isCancelledBySeller !==
      (order.fulfillment?.channelStatus === 'CANCELLED')
   ) {
      await tx
         .update(fulfillmentsTable)
         .set({ channelStatus: isCancelledBySeller ? 'CANCELLED' : null })
         .where(eq(fulfillmentsTable.orderId, order.id));
   }
}

/**
 * See "Cancellation by the channel" in docs/architecture/orders.md. The buyer's
 * cancellation and the seller's are remembered apart: staff cancel and restore
 * as the seller, and that must never hide what the buyer does.
 *
 * Cancelled = no items left. Once something is handed over or recorded that is
 * all it changes, and staff decide. It isn't remembered then, so it still
 * cancels the order when nothing is handed over any more.
 *
 * Call it after the pull's positions and shipments are saved.
 */
export async function applyChannelCancellation(
   tx: Tx,
   order: OrderFacts,
   { cancelledAt, fulfillmentStatus }: Incoming,
): Promise<void> {
   const seenByBuyer = order.sourceCancelledAt;
   const seenBySeller = order.fulfillment?.channelStatus === 'CANCELLED';
   const bySeller = fulfillmentStatus === 'CANCELLED';
   const isNew =
      (cancelledAt !== null && !seenByBuyer) || (bySeller && !seenBySeller);

   if (isNew && (isRecorded(order.status) || isHandedOver(order))) {
      await tx
         .update(positionsTable)
         .set({ sourceQuantity: 0 })
         .where(
            and(
               eq(positionsTable.orderId, order.id),
               eq(positionsTable.kind, 'PRODUCT'),
            ),
         );
      // Only what was taken back is forgotten.
      await remember(
         tx,
         order,
         cancelledAt && seenByBuyer,
         bySeller && seenBySeller,
      );
      return;
   }

   await remember(tx, order, cancelledAt && (seenByBuyer ?? cancelledAt), bySeller);

   if (isNew) {
      if (order.status === 'PENDING') {
         await markCancelled(tx, [order.id], 'CHANNEL');
      }
      return;
   }

   const isTakenBack =
      !cancelledAt && !bySeller && (seenByBuyer !== null || seenBySeller);

   if (isTakenBack && canChannelRestore(order, order.channel)) {
      await markPending(tx, [order.id]);
   }
}
