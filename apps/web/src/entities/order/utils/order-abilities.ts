import type { FullOrder } from '@wae/contract';
import {
   isHandedOver,
   isPositionHandedOver,
   isValidShipment,
   returnableQuantity,
} from '@wae/kernel';
import type { PositionModel, ShipmentModel } from '../types';

/** Staff set the shipping status until something is handed over. */
export function canChangeShipping(order: FullOrder): boolean {
   const { fulfillment, status } = order;

   return (
      fulfillment !== null &&
      status !== 'CANCELLED' &&
      status !== 'REFUNDED' &&
      !isHandedOver({ ...order, fulfillment })
   );
}

/** The buyer can get the items by hand only when no parcel is on its way. */
export const canMarkDelivered = ({
   fulfillment,
   status,
   shipments,
}: FullOrder): boolean =>
   fulfillment !== null &&
   fulfillment.deliveredAt === null &&
   status !== 'CANCELLED' &&
   !shipments.some(isValidShipment);

export const canMarkTrackingNumbers = (
   order: FullOrder,
   shipment: ShipmentModel,
): boolean => {
   const ids = new Set(shipment.positions.map(({ id }) => id));

   return (
      order.status !== 'CANCELLED' &&
      !order.positions.some((p) => ids.has(p.id) && p.returns.length > 0)
   );
};

/** Items that came back, or still can because the buyer has them. */
export const returnPositions = (order: FullOrder): Array<PositionModel> =>
   order.positions.filter(
      (position) =>
         position.kind === 'PRODUCT' &&
         (position.returns.length > 0 ||
            (isPositionHandedOver(order, position.id) &&
               returnableQuantity(position) > 0)),
   );

/** Items the channel removed before recording; staff may keep them. */
export const restorableQuantity = (
   order: Pick<FullOrder, 'status'>,
   { removedQuantity, restoredQuantity }: PositionModel,
): number =>
   order.status === 'PENDING' ? removedQuantity + restoredQuantity : 0;
