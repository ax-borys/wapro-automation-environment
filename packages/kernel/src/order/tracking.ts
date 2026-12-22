import type { Channel, Fulfillment, ImportFailure, Order } from '@wae/contract';

/** What the rules say about the order's row in tracked_orders. */
export type Tracking =
   | { tracked: false }
   | { tracked: true; until: Date | null };

export type TrackingFacts = Pick<
   Order,
   'status' | 'cancelledBy' | 'cancelledAt'
> & {
   fulfillment: Pick<Fulfillment, 'status' | 'shippedAt'> | null;
   /** createdAt starts the retry window: a failure seen again is recreated. */
   importFailure: Pick<ImportFailure, 'dismissedAt' | 'createdAt'> | null;
};

export type TrackingWindows = Pick<
   Channel,
   'cancellationWindow' | 'retryWindow' | 'shippingWindow'
>;

const after = (date: Date, seconds: number) =>
   new Date(date.getTime() + seconds * 1000);

const NOT_TRACKED: Tracking = { tracked: false };

/**
 * See "tracked_orders" in docs/architecture/orders.md. Windows are in seconds.
 * Staff can still add or remove the row by hand.
 */
export function trackingOf(
   facts: TrackingFacts,
   windows: TrackingWindows,
): Tracking {
   const failure = facts.importFailure;

   if (failure && failure.dismissedAt === null) {
      return {
         tracked: true,
         until: after(failure.createdAt, windows.retryWindow),
      };
   }

   if (facts.status === 'REFUNDED') {
      return NOT_TRACKED;
   }

   if (facts.status === 'CANCELLED') {
      if (
         facts.cancelledBy !== 'CHANNEL' ||
         !facts.cancelledAt ||
         windows.cancellationWindow === 0
      ) {
         return NOT_TRACKED;
      }

      return {
         tracked: true,
         until: after(facts.cancelledAt, windows.cancellationWindow),
      };
   }

   const status = facts.fulfillment?.status;

   if (status === 'RETURNED' || status === 'DELIVERED') {
      return NOT_TRACKED;
   }

   const shippedAt = facts.fulfillment?.shippedAt;

   if (shippedAt && (status === 'SHIPPED' || status === 'PARTIALLY_RETURNED')) {
      return { tracked: true, until: after(shippedAt, windows.shippingWindow) };
   }

   return { tracked: true, until: null };
}
