import { refundsTable } from '@wae/db';
import type { Tx } from '@wae/db';
import {
   refundLeftFor,
   refundNeededQuantity,
   refundableQuantity,
   staffConfirmRefund,
} from '@wae/kernel';
import { newId } from '@wae/lib';
import type { OrderFacts } from '../../services/order-facts';
import { removeRefundedItems } from '../../services/take-back-items';

/** Refunds up to the given amount, at most what is left of the position. */
async function refundPosition(
   tx: Tx,
   order: OrderFacts,
   position: OrderFacts['positions'][number],
   upTo: number,
   createdAt: Date,
): Promise<void> {
   const amount = Math.min(upTo, refundLeftFor(order, position));

   if (amount > 0) {
      await tx.insert(refundsTable).values({
         id: newId(),
         orderId: order.id,
         positionId: position.id,
         amount,
         createdAt,
      });
   }
}

/**
 * Refunds items the channel removed after recording, if nothing was handed
 * over, and the delivery too once no items are left. Otherwise staff confirm
 * the refund (isRefundNeeded). Call it once the pull's shipments are saved.
 */
export async function refundRemovals(tx: Tx, order: OrderFacts): Promise<void> {
   if (staffConfirmRefund(order)) {
      return;
   }

   const now = new Date();
   const removals = order.positions
      .map((position) => ({
         position,
         quantity: refundNeededQuantity(position),
      }))
      .filter(({ quantity }) => quantity > 0);

   for (const { position, quantity } of removals) {
      await removeRefundedItems(tx, position, quantity);
      await refundPosition(
         tx,
         order,
         position,
         quantity * position.unitPrice,
         now,
      );
   }

   const itemsLeft = order.positions
      .filter((p) => p.kind === 'PRODUCT')
      .some((p) => refundableQuantity(p) > refundNeededQuantity(p));

   // Only when this pull removed the last items: staff may have refunded them
   // earlier and kept the delivery on purpose.
   if (removals.length === 0 || itemsLeft) {
      return;
   }

   for (const position of order.positions) {
      if (position.kind === 'DELIVERY') {
         await refundPosition(tx, order, position, position.unitPrice, now);
      }
   }
}
