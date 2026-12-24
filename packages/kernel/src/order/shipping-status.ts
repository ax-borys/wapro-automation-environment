import { CHANNEL_FULFILLMENT_STATUSES } from '@wae/contract';
import type { Fulfillment, Order, Position } from '@wae/contract';
import type { ParcelFacts } from './parcels';
import {
   hasItemsLeft,
   isEverythingSent,
   isSending,
   leftQuantity,
} from './parcels';

type FulfillmentStatus = Fulfillment['status'];

/** The shipping statuses of an order with items that have no parcel. */
export const UNSENT_STATUSES = [
   ...CHANNEL_FULFILLMENT_STATUSES,
   'PARTIALLY_SHIPPED',
] as const;

/** Whether staff and the channel set it; the others follow from facts. */
export const isBeforeShipping = (
   status: FulfillmentStatus,
): status is (typeof CHANNEL_FULFILLMENT_STATUSES)[number] =>
   CHANNEL_FULFILLMENT_STATUSES.some((s) => s === status);

/** What says whether the buyer got something. A FullOrder fits. */
export type HandoverFacts = {
   fulfillment: Pick<Fulfillment, 'deliveredAt'> | null;
   shipments: Array<Parameters<typeof isSending>[0]>;
};

/** Everything the shipping status follows from. A FullOrder fits. */
export type ShippingFacts = Pick<Order, 'status'> & {
   fulfillment: Pick<Fulfillment, 'status' | 'channelStatus' | 'deliveredAt'>;
   positions: Array<
      ParcelFacts['positions'][number] & Pick<Position, 'returnedQuantity'>
   >;
   shipments: ParcelFacts['shipments'];
};

/** Whether the buyer got, or is getting, something: a parcel or a handover. */
export const isHandedOver = (facts: HandoverFacts) =>
   Boolean(facts.fulfillment?.deliveredAt) ||
   facts.shipments.some(isSending);

/**
 * The status while nothing is sent: the stored one, or after a shipment or a
 * cancellation replaced it, the last one the channel had.
 */
function statusBeforeShipping({
   status,
   channelStatus,
}: ShippingFacts['fulfillment']): FulfillmentStatus {
   if (isBeforeShipping(status)) {
      return status;
   }

   return channelStatus && isBeforeShipping(channelStatus)
      ? channelStatus
      : 'PENDING';
}

/**
 * The shipping status, as in docs/architecture/orders.md. It follows from the
 * items and the parcels that hold them.
 */
export function shippingStatusOf(facts: ShippingFacts): FulfillmentStatus {
   const products = facts.positions.filter((p) => p.kind === 'PRODUCT');

   if (!isHandedOver(facts)) {
      if (facts.status === 'CANCELLED' || !hasItemsLeft(facts)) {
         return 'CANCELLED';
      }

      return statusBeforeShipping(facts.fulfillment);
   }

   const isAllSent = isEverythingSent(facts);
   // Removed items aren't expected back.
   const expected = products.filter((p) => leftQuantity(p) > 0);

   if (
      isAllSent &&
      expected.length > 0 &&
      expected.every((p) => p.returnedQuantity >= leftQuantity(p))
   ) {
      return 'RETURNED';
   }

   if (products.some((p) => p.returnedQuantity > 0)) {
      return 'PARTIALLY_RETURNED';
   }

   if (facts.fulfillment.deliveredAt) {
      return 'DELIVERED';
   }

   return isAllSent ? 'SHIPPED' : 'PARTIALLY_SHIPPED';
}
