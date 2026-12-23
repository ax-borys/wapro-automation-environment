import type { Order, Position } from '@wae/contract';
import type { SendingFacts, ShipmentFacts } from './parcels';
import {
   hasItemsLeft,
   hasReturnedItems,
   isValidShipment,
   sentQuantity,
} from './parcels';
import type { HandoverFacts } from './shipping-status';
import { isHandedOver } from './shipping-status';

/**
 * What staff can do with an order: the services refuse the rest, and the web
 * app doesn't offer it. A FullOrder fits everywhere.
 */

type ShippedOrder = Pick<Order, 'status'> &
   HandoverFacts & {
      positions: Array<
         Pick<
            Position,
            'kind' | 'quantity' | 'removedQuantity' | 'returnedQuantity'
         >
      >;
   };

/** Staff set the shipping status while there are items to send. */
export const canChangeShipping = (order: ShippedOrder): boolean =>
   order.fulfillment !== null &&
   order.status !== 'CANCELLED' &&
   hasItemsLeft(order) &&
   !isHandedOver(order);

/**
 * Why staff can't mark the order delivered by hand or, once it is, clear that;
 * or null.
 */
export function deliveryProblem(order: ShippedOrder): string | null {
   if (order.fulfillment === null) {
      return 'has no shipping';
   }

   if (order.fulfillment.deliveredAt) {
      // They came back, so they were handed over.
      return order.positions.some((p) => p.returnedQuantity > 0)
         ? 'has returned items. Undo their return first'
         : null;
   }

   if (order.status === 'CANCELLED') {
      return 'is cancelled. Restore it first';
   }

   if (!hasItemsLeft(order)) {
      return 'has no items left to deliver';
   }

   // The parcel says when the buyer has the items.
   return order.shipments.some(isValidShipment)
      ? 'has a valid shipment. Mark it first'
      : null;
}

/** Why a shipment's tracking numbers can't be marked or unmarked, or null. */
export function markingProblem(
   order: Pick<Order, 'status'> & {
      positions: Array<Pick<Position, 'id' | 'returnedQuantity'>>;
   },
   shipment: Pick<ShipmentFacts, 'items'>,
): string | null {
   if (order.status === 'CANCELLED') {
      return 'its order is cancelled. Restore it first';
   }

   // A return proves the parcel was handed over.
   return hasReturnedItems(order, shipment)
      ? 'its items have been returned'
      : null;
}

/** How many of the position's items can be recorded as returned, in total. */
export function maxReturnedQuantity(
   facts: SendingFacts,
   position: Pick<
      Position,
      'id' | 'kind' | 'quantity' | 'removedQuantity' | 'returnedQuantity'
   >,
): number {
   if (position.kind !== 'PRODUCT') {
      return 0;
   }

   return Math.max(position.returnedQuantity, sentQuantity(facts, position));
}
