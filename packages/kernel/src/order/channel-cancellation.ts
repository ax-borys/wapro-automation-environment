import type { Channel, Order, Position } from '@wae/contract';
import type { HandoverFacts } from './shipping-status';
import { isHandedOver } from './shipping-status';

/**
 * Whether the channel can take its cancellation back: only its own, within
 * the channel's window. A window of 0 = never.
 */
export function canChannelRestore(
   order: Pick<Order, 'cancelledAt' | 'cancelledBy'>,
   channel: Pick<Channel, 'cancellationWindow'>,
   now: Date = new Date(),
): boolean {
   const window = channel.cancellationWindow * 1000;

   return (
      order.cancelledBy === 'CHANNEL' &&
      order.cancelledAt !== null &&
      window > 0 &&
      now.getTime() <= order.cancelledAt.getTime() + window
   );
}

/**
 * The channel cancelled a shipped order that isn't recorded yet, so it can't be
 * cancelled here. Staff mark the parcel and cancel, or record it and refund.
 * Items staff restored count as their decision to go on.
 */
export const isCancelledAfterShipping = (
   order: Pick<Order, 'status'> &
      HandoverFacts & {
         positions: Array<
            Pick<Position, 'kind' | 'sourceQuantity' | 'restoredQuantity'>
         >;
      },
) =>
   order.status === 'PENDING' &&
   isHandedOver(order) &&
   order.positions
      .filter((p) => p.kind === 'PRODUCT')
      .every((p) => p.sourceQuantity === 0 && p.restoredQuantity === 0);
