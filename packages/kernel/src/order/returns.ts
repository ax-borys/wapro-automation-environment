import type { Position, Return } from '@wae/contract';
import type { ShippingFacts } from './shipping-status';
import { isValidShipment } from './shipping-status';

type CountedPosition = Pick<Position, 'quantity' | 'removedQuantity'>;

/** Whether the buyer got the position's items: by parcel or by hand. */
export const isPositionHandedOver = (
   facts: Pick<ShippingFacts, 'shipments'> & {
      fulfillment: Pick<ShippingFacts['fulfillment'], 'deliveredAt'> | null;
   },
   positionId: string,
) =>
   Boolean(facts.fulfillment?.deliveredAt) ||
   facts.shipments
      .filter(isValidShipment)
      .some((s) => s.positions.some((p) => p.id === positionId));

/** Items that weren't removed, so they can be refunded. */
export const refundableQuantity = (position: CountedPosition) =>
   position.quantity - position.removedQuantity;

/**
 * What the order costs: items that weren't removed, and the delivery. Equals
 * the channel's total, plus the items staff restored.
 */
export const orderTotalOf = (
   positions: Array<CountedPosition & Pick<Position, 'unitPrice'>>,
) =>
   positions.reduce((sum, p) => sum + refundableQuantity(p) * p.unitPrice, 0);

/** Items that may still come back: not removed, not returned. */
export const returnableQuantity = (
   position: CountedPosition & { returns: Array<Pick<Return, 'quantity'>> },
) =>
   refundableQuantity(position) -
   position.returns.reduce((sum, r) => sum + r.quantity, 0);
