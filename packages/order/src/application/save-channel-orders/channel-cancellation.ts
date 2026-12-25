import { fulfillmentsTable, ordersTable, positionsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import type { Order, RecordedChannelOrder } from '@wae/contract';
import {
   canChannelRestore,
   followCancellations,
   isNothingLeft,
} from '@wae/kernel';
import { and, eq } from 'drizzle-orm';
import type { OrderFacts } from '../../services/order-facts';
import { loadOrderFacts } from '../../services/order-facts';
import { markCancelled, markPending } from '../../services/move-orders';

type Incoming = Pick<
   RecordedChannelOrder,
   'cancelledAt' | 'fulfillmentStatus'
>;

/** Whose cancellations the channel shows now. */
const shownBy = ({ cancelledAt, fulfillmentStatus }: Incoming) => ({
   byBuyer: cancelledAt !== null,
   bySeller: fulfillmentStatus === 'CANCELLED',
});

/** Whether the channel shows the order cancelled, by whoever. */
export function isShownCancelled(incoming: Incoming): boolean {
   const { byBuyer, bySeller } = shownBy(incoming);

   return byBuyer || bySeller;
}

/**
 * Saves what became of each cancellation. "Last seen" becomes CANCELLED only
 * once the seller's counted: until then shipping can fall back to the status
 * before it.
 */
async function saveCancellations(
   tx: Tx,
   order: OrderFacts,
   { cancelledAt }: Incoming,
   {
      buyerCancellation,
      sellerCancellation,
   }: Pick<Order, 'buyerCancellation' | 'sellerCancellation'>,
): Promise<void> {
   await tx
      .update(ordersTable)
      .set({
         buyerCancellation,
         sourceCancelledAt: cancelledAt && (order.sourceCancelledAt ?? cancelledAt),
         sellerCancellation,
      })
      .where(eq(ordersTable.id, order.id));

   const wasLastSeen = order.fulfillment?.channelStatus === 'CANCELLED';

   if (sellerCancellation === 'COUNTED' && !wasLastSeen) {
      await tx
         .update(fulfillmentsTable)
         .set({ channelStatus: 'CANCELLED' })
         .where(eq(fulfillmentsTable.orderId, order.id));
   }

   if (sellerCancellation === null && wasLastSeen) {
      await tx
         .update(fulfillmentsTable)
         .set({ channelStatus: null })
         .where(eq(fulfillmentsTable.orderId, order.id));
   }
}

/**
 * Forgets the cancellations once the channel shows none, and restores the order
 * if the channel cancelled it and its window isn't over. Call it before
 * anything else of the pull is saved: the parcels of a cancelled order don't
 * follow the channel.
 */
export async function endChannelCancellation(
   tx: Tx,
   orderId: string,
   incoming: Incoming,
): Promise<void> {
   if (isShownCancelled(incoming)) {
      return;
   }

   const order = await loadOrderFacts(tx, orderId);

   await saveCancellations(tx, order, incoming, {
      buyerCancellation: null,
      sellerCancellation: null,
   });

   if (canChannelRestore(order, order.channel)) {
      await markPending(tx, [orderId]);
   }
}

/**
 * See "Cancellation by the channel" in docs/architecture/orders.md. The buyer's
 * cancellation and the seller's are remembered apart: staff cancel and restore
 * as the seller, and that must never hide what the buyer does.
 *
 * Cancelled = no items left. Once something is handed over or recorded that is
 * all it changes, and staff decide. A new one asks them again, also when they
 * restored items after an earlier one.
 *
 * Call it after the pull's positions and shipments are saved.
 */
export async function applyChannelCancellation(
   tx: Tx,
   orderId: string,
   incoming: Incoming,
): Promise<void> {
   // endChannelCancellation() did the rest.
   if (!isShownCancelled(incoming)) {
      return;
   }

   const order = await loadOrderFacts(tx, orderId);
   const followed = followCancellations(order, shownBy(incoming));

   await saveCancellations(tx, order, incoming, followed);

   if (isNothingLeft(followed)) {
      await tx
         .update(positionsTable)
         .set({
            sourceQuantity: 0,
            ...(followed.needsDecision && { restoredQuantity: 0 }),
         })
         .where(
            and(
               eq(positionsTable.orderId, orderId),
               eq(positionsTable.kind, 'PRODUCT'),
            ),
         );
   }

   if (followed.cancelsOrder) {
      await markCancelled(tx, [orderId], 'CHANNEL');
   }
}
