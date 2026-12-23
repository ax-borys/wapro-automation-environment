import type { Channel, Order, Position } from '@wae/contract';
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
