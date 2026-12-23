import type { ChannelOffer, ChannelOrder } from '@wae/contract';
import currency from 'currency.js';
import type { RawOrder, RawShipment } from '../types';

type RawPayment = NonNullable<RawOrder['payment']>;

/** null = WAE decides these itself, from parcels and returns. */
const FULFILLMENT_STATUSES = {
   NEW: 'PENDING',
   PROCESSING: 'PREPARING',
   SUSPENDED: 'SUSPENDED',
   READY_FOR_SHIPMENT: 'READY',
   READY_FOR_PICKUP: 'READY',
   SENT: null,
   PICKED_UP: null,
   RETURNED: null,
   CANCELLED: 'CANCELLED',
} satisfies Record<
   RawOrder['fulfillment']['status'],
   ChannelOrder['fulfillmentStatus']
>;

/** By the buyer or Allegro. An order without items left is cancelled too. */
const isCancelledByBuyer = (order: RawOrder): boolean =>
   order.status === 'CANCELLED' ||
   order.lineItems.every(({ quantity }) => quantity === 0);

const isCancelled = (order: RawOrder): boolean =>
   isCancelledByBuyer(order) || order.fulfillment.status === 'CANCELLED';

const toGrosze = (price: { amount: string }) => currency(price.amount).intValue;

const toDate = (date: string | null) => (date === null ? null : new Date(date));

/** null when a part is missing: an incomplete address is of no use. */
function mapAddress(address: {
   street: string | null;
   city: string | null;
   postalCode: string | null;
   countryCode: string | null;
}): ChannelOrder['buyer']['address'] {
   const { street, city, postalCode, countryCode } = address;

   return street && city && postalCode && countryCode
      ? { street, city, postalCode, countryCode }
      : null;
}

const mapBuyer = ({ buyer }: RawOrder): ChannelOrder['buyer'] => ({
   externalId: buyer.guest ? null : buyer.login,
   firstName: buyer.firstName,
   lastName: buyer.lastName,
   companyName: buyer.companyName,
   email: buyer.email,
   phoneNumber: buyer.phoneNumber,
   address:
      buyer.address &&
      mapAddress({ ...buyer.address, postalCode: buyer.address.postCode }),
});

function mapRecipient({ delivery }: RawOrder) {
   if (!delivery?.address) {
      return null;
   }

   const { zipCode, street, city, countryCode, ...contact } = delivery.address;

   return {
      ...contact,
      email: null,
      address: { street, city, countryCode, postalCode: zipCode },
   };
}

function mapPickupPoint(
   point: NonNullable<RawOrder['delivery']>['pickupPoint'],
): ChannelOrder['delivery']['pickupPoint'] {
   const address =
      point?.address &&
      mapAddress({ ...point.address, postalCode: point.address.zipCode });

   return point && address
      ? {
           externalId: point.id,
           name: point.name,
           description: point.description,
           address,
        }
      : null;
}

const mapDelivery = ({ delivery }: RawOrder) =>
   delivery && {
      method: delivery.method && {
         externalId: delivery.method.id,
         name: delivery.method.name ?? delivery.method.id,
      },
      cost: delivery.cost ? toGrosze(delivery.cost) : 0,
      packages: delivery.calculatedNumberOfPackages || 1,
      pickupPoint: mapPickupPoint(delivery.pickupPoint),
   };

/** What the buyer paid. null = nothing, or cash on delivery: we don't track that. */
const paidAmount = ({ type, paidAmount: paid }: RawPayment) =>
   (type !== 'CASH_ON_DELIVERY' && paid && toGrosze(paid)) || null;

function mapPayment(
   payment: RawPayment,
   expectedAmount: number,
   unpaidStatus: 'PENDING' | 'CANCELLED',
): ChannelOrder['payments'][number] {
   const paid = paidAmount(payment);

   return {
      externalId: payment.id,
      status: paid ? 'PAID' : unpaidStatus,
      amount: paid ?? expectedAmount,
      paidAt: paid ? toDate(payment.finishedAt) : null,
   };
}

function mapPayments(order: RawOrder): ChannelOrder['payments'] {
   const unpaidStatus = isCancelled(order) ? 'CANCELLED' : 'PENDING';
   const total = toGrosze(order.summary.totalToPay);

   return [
      ...(order.payment ? [mapPayment(order.payment, total, unpaidStatus)] : []),
      ...order.surcharges.map((extra) => mapPayment(extra, 0, unpaidStatus)),
   ];
}

/** The buyer pays after getting the goods, or by an agreed date. */
const isPostpaid = (order: RawOrder) =>
   order.payment?.type === 'CASH_ON_DELIVERY' ||
   order.payment?.type === 'EXTENDED_TERM';

/**
 * One shipment per parcel. Allegro lists its items without quantities, and may
 * list one the order no longer has.
 */
const mapShipments = (
   { lineItems }: RawOrder,
   shipments: Array<RawShipment>,
): ChannelOrder['shipments'] =>
   shipments.map((shipment) => {
      const ids = lineItems.map(({ id }) => id);
      const held = new Set(shipment.lineItems.map(({ id }) => id));

      return {
         externalId: shipment.id,
         trackingNumbers: shipment.waybill
            ? [
                 {
                    number: shipment.waybill,
                    carrier:
                       shipment.carrierName ?? shipment.carrierId ?? 'OTHER',
                 },
              ]
            : [],
         positions: (held.size ? ids.filter((id) => held.has(id)) : ids).map(
            (externalId) => ({ externalId, quantity: null }),
         ),
      };
   });

/** When the first item was bought. Without items nobody can tell any more. */
function mapPlacedAt({ lineItems, updatedAt }: RawOrder): Date | null {
   if (!lineItems.length) {
      return new Date(updatedAt);
   }

   const times = lineItems.flatMap(({ boughtAt }) =>
      boughtAt === null ? [] : [new Date(boughtAt).getTime()],
   );

   return times.length ? new Date(Math.min(...times)) : null;
}

/**
 * Translates an Allegro order into a ChannelOrder. What Allegro left out is
 * null, also where ChannelOrder needs a value: parseChannelOrders() then
 * reports it as a failed order.
 */
export function mapOrder(
   order: RawOrder,
   shipments: Array<RawShipment>,
   offers: ReadonlyMap<string, ChannelOffer>,
) {
   return {
      externalId: order.id,
      placedAt: mapPlacedAt(order),
      sourceUpdatedAt: new Date(order.updatedAt),
      // Allegro doesn't say when, so it's when we saw it. The core keeps the
      // first one.
      cancelledAt: isCancelledByBuyer(order) ? new Date() : null,
      paymentType: isPostpaid(order) ? 'POSTPAID' : 'PREPAID',
      buyer: mapBuyer(order),
      recipient: mapRecipient(order),
      delivery: mapDelivery(order),
      positions: order.lineItems.map(({ id, offer, quantity, price }) => ({
         externalId: id,
         offerExternalId: offer.id,
         title: offers.get(offer.id)?.title ?? offer.name,
         imgSrc: offers.get(offer.id)?.imgSrc ?? null,
         quantity,
         unitPrice: toGrosze(price),
      })),
      shipments: mapShipments(order, shipments),
      payments: mapPayments(order),
      fulfillmentStatus: FULFILLMENT_STATUSES[order.fulfillment.status],
      requiredDocumentType: order.invoice?.required ? 'INVOICE' : 'RECEIPT',
      total: toGrosze(order.summary.totalToPay),
      buyerNote: order.messageToSeller,
      sellerNote: order.note?.text ?? null,
   };
}
