import { ordersTable } from '@wae/db';
import type { Tx } from '@wae/db';
import { canChannelRestore } from '@wae/kernel';
import { eq } from 'drizzle-orm';
import type { OrderFacts } from '../../services/order-facts';
import { isOrderHandedOver } from '../../services/order-facts';
import { markCancelled, markPending } from '../../services/move-orders';

const setSourceCancelledAt = (tx: Tx, id: string, date: Date | null) =>
   tx
      .update(ordersTable)
      .set({ sourceCancelledAt: date })
      .where(eq(ordersTable.id, id));

/**
 * See "Cancellation by the channel" in docs/architecture/orders.md. Only for
 * orders that aren't recorded.
 */
export async function applyChannelCancellation(
   tx: Tx,
   order: OrderFacts,
   cancelledAt: Date | null,
): Promise<void> {
   if (cancelledAt) {
      // Counted once, so an order staff restored stays restored. While
      // something is handed over it isn't counted: it applies once nothing is.
      if (order.sourceCancelledAt || isOrderHandedOver(order)) {
         return;
      }

      await setSourceCancelledAt(tx, order.id, cancelledAt);

      if (order.status === 'PENDING') {
         await markCancelled(tx, [order.id], 'CHANNEL');
      }
      return;
   }

   if (!order.sourceCancelledAt) {
      return;
   }

   // Taken back: cancelling again counts.
   await setSourceCancelledAt(tx, order.id, null);

   if (canChannelRestore(order, order.channel)) {
      await markPending(tx, [order.id]);
   }
}
