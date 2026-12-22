import { CHANNEL_FULFILLMENT_STATUSES } from '@wae/contract';
import type { Fulfillment, Order, Position } from '@wae/contract';

type FulfillmentStatus = Fulfillment['status'];

/** Whether staff and the channel set it; the others follow from facts. */
export const isBeforeShipping = (
   status: FulfillmentStatus,
): status is (typeof CHANNEL_FULFILLMENT_STATUSES)[number] =>
   CHANNEL_FULFILLMENT_STATUSES.some((s) => s === status);

/** What says whether the buyer got something. A FullOrder fits. */
export type HandoverFacts = {
   fulfillment: Pick<Fulfillment, 'deliveredAt'> | null;
   shipments: Array<{ trackingNumbers: Array<{ markedAt: Date | null }> }>;
};

/** Everything the shipping status follows from. A FullOrder fits. */
export type ShippingFacts = Pick<Order, 'status'> & {
   fulfillment: Pick<Fulfillment, 'status' | 'deliveredAt'>;
   positions: Array<
      Pick<
         Position,
         'id' | 'kind' | 'quantity' | 'removedQuantity' | 'returnedQuantity'
      >
   >;
   shipments: Array<{
      positions: Array<Pick<Position, 'id'>>;
      trackingNumbers: Array<{ markedAt: Date | null }>;
   }>;
};

/** A shipment is valid while one of its numbers isn't marked. */
export const isValidShipment = (
   shipment: HandoverFacts['shipments'][number],
) => shipment.trackingNumbers.some((number) => number.markedAt === null);

/** Whether the buyer got, or is getting, something: a parcel or a handover. */
export const isHandedOver = (facts: HandoverFacts) =>
   Boolean(facts.fulfillment?.deliveredAt) ||
   facts.shipments.some(isValidShipment);

/**
 * The shipping status, as in docs/architecture/orders.md. Before anything is
 * handed over it keeps the stored status (set by staff or the channel), or
 * falls back to PENDING when the stored one came from a shipment.
 */
export function shippingStatusOf(facts: ShippingFacts): FulfillmentStatus {
   const products = facts.positions.filter((p) => p.kind === 'PRODUCT');

   if (!isHandedOver(facts)) {
      const allRemoved = products.every(
         (p) => p.removedQuantity >= p.quantity,
      );

      if (facts.status === 'CANCELLED' || allRemoved) {
         return 'CANCELLED';
      }

      const stored = facts.fulfillment.status;

      return isBeforeShipping(stored) ? stored : 'PENDING';
   }

   // Every item delivered without a parcel, or the ones valid parcels hold.
   const handedOverIds = new Set(
      facts.fulfillment.deliveredAt
         ? products.map((p) => p.id)
         : facts.shipments
              .filter(isValidShipment)
              .flatMap((s) => s.positions.map((p) => p.id)),
   );
   // Removed items aren't expected back.
   const expected = products
      .filter((p) => handedOverIds.has(p.id))
      .map((p) => ({
         count: p.quantity - p.removedQuantity,
         returned: p.returnedQuantity,
      }))
      .filter((p) => p.count > 0);

   if (expected.length > 0 && expected.every((p) => p.returned >= p.count)) {
      return 'RETURNED';
   }

   if (products.some((p) => p.returnedQuantity > 0)) {
      return 'PARTIALLY_RETURNED';
   }

   return facts.fulfillment.deliveredAt ? 'DELIVERED' : 'SHIPPED';
}
