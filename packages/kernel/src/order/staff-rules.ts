import type { Order, Position } from '@wae/contract';
import { isPositionHandedOver, refundableQuantity } from './returns';
import type { HandoverFacts } from './shipping-status';
import { isHandedOver, isValidShipment } from './shipping-status';

/**
 * What staff can do with an order: the services refuse the rest, and the web
 * app doesn't offer it. A FullOrder fits everywhere.
 */

/** Staff set the shipping status until something is handed over. */
export const canChangeShipping = (
   order: Pick<Order, 'status'> & HandoverFacts,
): boolean =>
   order.fulfillment !== null &&
   order.status !== 'CANCELLED' &&
   order.status !== 'REFUNDED' &&
   !isHandedOver(order);

/** Why the order can't be marked delivered by hand, or null. */
export function deliveryProblem(
   order: Pick<Order, 'status'> & HandoverFacts,
): string | null {
   if (order.fulfillment === null) {
      return 'has no shipping';
   }

   if (order.status === 'CANCELLED') {
      return 'is cancelled. Restore it first';
   }

   // The parcel says when the buyer has the items.
   return order.shipments.some(isValidShipment)
      ? 'has a valid shipment. Mark it first'
      : null;
}

/** Why a shipment's tracking numbers can't be marked or unmarked, or null. */
export function markingProblem(
   order: Pick<Order, 'status'>,
   shipmentPositions: Array<Pick<Position, 'returnedQuantity'>>,
): string | null {
   if (order.status === 'CANCELLED') {
      return 'its order is cancelled. Restore it first';
   }

   // A return proves the parcel was handed over.
   return shipmentPositions.some((p) => p.returnedQuantity > 0)
      ? 'its items have been returned'
      : null;
}

/** How many of the position's items can be recorded as returned, in total. */
export function maxReturnedQuantity(
   facts: Parameters<typeof isPositionHandedOver>[0],
   position: Pick<
      Position,
      'id' | 'kind' | 'quantity' | 'removedQuantity' | 'returnedQuantity'
   >,
): number {
   if (position.kind !== 'PRODUCT') {
      return 0;
   }

   return isPositionHandedOver(facts, position.id)
      ? Math.max(position.returnedQuantity, refundableQuantity(position))
      : position.returnedQuantity;
}

/**
 * How many items the channel removed that staff may keep, in total. Only
 * before recording: after that they aren't on the receipt, or are refunded.
 */
export const restorableQuantity = (
   order: Pick<Order, 'status'>,
   position: Pick<Position, 'removedQuantity' | 'restoredQuantity'>,
): number =>
   order.status === 'PENDING'
      ? position.removedQuantity + position.restoredQuantity
      : 0;
