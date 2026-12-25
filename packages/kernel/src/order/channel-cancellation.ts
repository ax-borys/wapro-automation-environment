import type { Channel, Order, Position } from '@wae/contract';
import { isRecorded } from './order-moves';
import type { RefundedFacts } from './refunds';
import { isRefundNeeded } from './refunds';
import { restorableQuantity } from './removals';
import type { HandoverFacts } from './shipping-status';
import { isHandedOver } from './shipping-status';
import { isOver, windowEnd } from './windows';

/**
 * Whether the channel can take its cancellation back: only its own, within
 * the channel's window.
 */
export function canChannelRestore(
   order: Pick<Order, 'cancelledAt' | 'cancelledBy'>,
   channel: Pick<Channel, 'cancellationWindow'>,
   now: Date = new Date(),
): boolean {
   return (
      order.cancelledBy === 'CHANNEL' &&
      order.cancelledAt !== null &&
      !isOver(windowEnd(order.cancelledAt, channel.cancellationWindow), now)
   );
}

/** What became of each cancellation the channel shows. An Order fits. */
type Cancellations = Pick<Order, 'buyerCancellation' | 'sellerCancellation'>;

/**
 * The channel cancelled a shipped order that isn't recorded yet, so it can't be
 * cancelled here. Staff mark the parcel and cancel, or record it and refund.
 * Not once they restored items: then they go on with it.
 */
export const isCancelledAfterShipping = (
   order: Pick<Order, 'status'> & HandoverFacts & Cancellations,
): boolean =>
   order.status === 'PENDING' &&
   isHandedOver(order) &&
   (order.buyerCancellation === 'OPEN' || order.sellerCancellation === 'OPEN');

/**
 * The channel cancelled a recorded order, and refunds took its unsent items
 * out. Nothing has to be done, but staff may have restored them before: a new
 * cancellation undoes that. They can restore them again.
 */
export const isCancelledAndRefunded = (
   order: Cancellations &
      RefundedFacts & {
         positions: Array<
            Parameters<typeof restorableQuantity>[1] &
               Pick<Position, 'unitPrice'>
         >;
      },
): boolean =>
   isRecorded(order.status) &&
   (order.buyerCancellation === 'OPEN' ||
      order.sellerCancellation === 'OPEN') &&
   !isRefundNeeded(order) &&
   order.positions.some((p) => restorableQuantity(order, p) > 0);

/** Staff have to decide again about what they overruled. */
const reopenCancellations = (order: Cancellations): Cancellations => ({
   buyerCancellation:
      order.buyerCancellation === 'OVERRULED' ? 'OPEN' : order.buyerCancellation,
   sellerCancellation:
      order.sellerCancellation === 'OVERRULED'
         ? 'OPEN'
         : order.sellerCancellation,
});

/**
 * What a pull makes of the cancellations it shows: the table under
 * "Cancellation by the channel" in docs/architecture/orders.md. Each one
 * cancels a pending order once, unless something is handed over.
 */
export function followCancellations(
   order: Pick<Order, 'status'> & HandoverFacts & Cancellations,
   shown: { byBuyer: boolean; bySeller: boolean },
): Cancellations & {
   /** The order has to be cancelled now. */
   cancelsOrder: boolean;
   /** Staff haven't seen one of them, so what they restored doesn't count. */
   needsDecision: boolean;
} {
   const follow = (
      isShown: boolean,
      known: Order['buyerCancellation'],
   ): Order['buyerCancellation'] => {
      if (!isShown) {
         return null;
      }

      return order.status === 'CANCELLED' ? 'COUNTED' : (known ?? 'OPEN');
   };
   const buyerCancellation = follow(shown.byBuyer, order.buyerCancellation);
   const sellerCancellation = follow(shown.bySeller, order.sellerCancellation);

   if (
      order.status === 'PENDING' &&
      !isHandedOver(order) &&
      (buyerCancellation === 'OPEN' || sellerCancellation === 'OPEN')
   ) {
      return {
         buyerCancellation: buyerCancellation && 'COUNTED',
         sellerCancellation: sellerCancellation && 'COUNTED',
         cancelsOrder: true,
         needsDecision: false,
      };
   }

   const needsDecision =
      (order.buyerCancellation === null && buyerCancellation === 'OPEN') ||
      (order.sellerCancellation === null && sellerCancellation === 'OPEN');

   return {
      ...(needsDecision
         ? reopenCancellations({ buyerCancellation, sellerCancellation })
         : { buyerCancellation, sellerCancellation }),
      cancelsOrder: false,
      needsDecision,
   };
}

/** Whether nothing is left on the channel, whatever quantities it lists. */
export const isNothingLeft = ({
   buyerCancellation,
   sellerCancellation,
}: Cancellations): boolean =>
   [buyerCancellation, sellerCancellation].some(
      (state) => state === 'OPEN' || state === 'OVERRULED',
   );

/**
 * What the cancellations become when staff restored items, or undid it. That
 * says something about them only while the channel has nothing left of the
 * order.
 */
export function cancellationsAfterRestoring(
   order: Cancellations & {
      positions: Array<
         Pick<Position, 'kind' | 'sourceQuantity' | 'restoredQuantity'>
      >;
   },
): Cancellations {
   const { buyerCancellation, sellerCancellation } = order;
   const products = order.positions.filter((p) => p.kind === 'PRODUCT');

   if (products.some((p) => p.sourceQuantity !== 0)) {
      return { buyerCancellation, sellerCancellation };
   }

   return products.some((p) => p.restoredQuantity > 0)
      ? {
           buyerCancellation: buyerCancellation && 'OVERRULED',
           sellerCancellation: sellerCancellation && 'OVERRULED',
        }
      : reopenCancellations(order);
}
