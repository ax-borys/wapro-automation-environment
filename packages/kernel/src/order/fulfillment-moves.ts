import type { Fulfillment } from '@wae/types';

type FulfillmentStatus = Fulfillment['status'];

const STEPS: ReadonlyArray<FulfillmentStatus> = [
   'PENDING',
   'PREPARING',
   'READY',
   'SHIPPED',
   'DELIVERED',
];

/**
 * PENDING → PREPARING → READY → SHIPPED → DELIVERED, plus RETURNED and
 * CANCELLED. Steps can be skipped, because a channel may not report each one.
 */
export function canMoveFulfillment(
   from: FulfillmentStatus,
   to: FulfillmentStatus,
): boolean {
   if (from === 'RETURNED' || from === 'CANCELLED') {
      return false;
   }
   if (to === 'RETURNED') {
      return true;
   }
   if (to === 'CANCELLED') {
      return from !== 'DELIVERED';
   }

   return STEPS.indexOf(to) > STEPS.indexOf(from);
}
