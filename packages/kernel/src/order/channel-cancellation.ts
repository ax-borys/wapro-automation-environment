import type { Channel, Order } from '@wae/contract';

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
