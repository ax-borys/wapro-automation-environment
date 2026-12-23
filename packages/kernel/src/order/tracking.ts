import type {
   Channel,
   Fulfillment,
   ImportFailure,
   Order,
   TrackedOrder,
} from '@wae/contract';
import { isRecorded } from './order-moves';
import type { ShippingFacts } from './shipping-status';
import { isValidShipment } from './shipping-status';
import { isOver, NO_END, windowEnd } from './windows';

/** What the rules say about the order's row in tracked_orders. */
export type Tracking =
   | { tracked: false }
   | { tracked: true; until: Date | null };

export type TrackingFacts = Pick<
   Order,
   'status' | 'cancelledBy' | 'cancelledAt'
> & {
   fulfillment: Pick<Fulfillment, 'status' | 'shippedAt'> | null;
   positions: ShippingFacts['positions'];
   shipments: Array<ShippingFacts['shipments'][number] & { createdAt: Date }>;
   importFailure: Pick<ImportFailure, 'dismissedAt'> | null;
   trackedOrder: Pick<TrackedOrder, 'window'> | null;
};

export type TrackingWindows = Pick<
   Channel,
   'cancellationWindow' | 'shippingWindow'
>;

const NOT_TRACKED: Tracking = { tracked: false };
const ALWAYS_TRACKED: Tracking = { tracked: true, until: null };

/**
 * When the last item got its parcel, or null while one still waits for it. A
 * parcel that replaces another one counts too: it's the one to watch.
 */
function allShippedAt(facts: TrackingFacts): Date | null {
   const shippedAt = facts.fulfillment?.shippedAt;
   const parcels = facts.shipments.filter(isValidShipment);
   const shipped = new Set(parcels.flatMap((s) => s.positions.map((p) => p.id)));
   const isWaiting = facts.positions.some(
      (p) =>
         p.kind === 'PRODUCT' &&
         p.quantity > p.removedQuantity &&
         !shipped.has(p.id),
   );

   if (!shippedAt || isWaiting) {
      return null;
   }

   return new Date(
      Math.max(
         shippedAt.getTime(),
         ...parcels.map(({ createdAt }) => createdAt.getTime()),
      ),
   );
}

/** See "tracked_orders" in docs/architecture/orders.md. */
export function trackingOf(
   facts: TrackingFacts,
   windows: TrackingWindows,
): Tracking {
   const own = facts.trackedOrder?.window ?? null;

   if (own === 0) {
      return NOT_TRACKED;
   }

   // A saved order whose update fails waits for one that works, or for staff.
   if (own === NO_END || facts.importFailure?.dismissedAt === null) {
      return ALWAYS_TRACKED;
   }

   if (facts.status === 'REFUNDED') {
      return NOT_TRACKED;
   }

   if (facts.status === 'CANCELLED') {
      return facts.cancelledBy === 'CHANNEL' && facts.cancelledAt
         ? {
              tracked: true,
              until: windowEnd(facts.cancelledAt, windows.cancellationWindow),
           }
         : NOT_TRACKED;
   }

   const status = facts.fulfillment?.status;

   if (status === 'RETURNED' || status === 'DELIVERED') {
      return NOT_TRACKED;
   }

   const shippedAt = allShippedAt(facts);

   return shippedAt
      ? {
           tracked: true,
           until: windowEnd(shippedAt, own ?? windows.shippingWindow),
        }
      : ALWAYS_TRACKED;
}

/** Whether the order is fetched again now. An ended row stays in the table. */
export const isTracked = (
   row: Pick<TrackedOrder, 'until'> | null,
   now: Date = new Date(),
): boolean => row !== null && !isOver(row.until, now);

/**
 * Whether WAE's copy of the order data is final, so that only shipping and
 * removals are followed: it's recorded, or staff dismissed its failed update.
 */
export const isCopyFinal = (
   order: Pick<Order, 'status'> & {
      importFailure: Pick<ImportFailure, 'dismissedAt'> | null;
   },
): boolean =>
   isRecorded(order.status) || Boolean(order.importFailure?.dismissedAt);

/** When an order that never got into WAE is dismissed. null = never. */
export const dismissalOf = (
   failure: Pick<ImportFailure, 'createdAt' | 'dismissWindow'>,
   channel: Pick<Channel, 'retryWindow'>,
): Date | null =>
   windowEnd(failure.createdAt, failure.dismissWindow ?? channel.retryWindow);
