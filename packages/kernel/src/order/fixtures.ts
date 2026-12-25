import type { FullOrder, FullPosition, Product } from '@wae/contract';

export const PLACED_AT = new Date('2026-12-20T10:00:00Z');
export const RECORDED_AT = new Date('2026-12-21T10:00:00Z');
export const CHANGED_AT = new Date('2026-12-22T10:00:00Z');
/** The moment the tests ask about. */
export const NOW = new Date('2026-12-23T13:20:00Z');

const dates = { createdAt: PLACED_AT, updatedAt: PLACED_AT };

const product: Product = {
   id: 'product',
   externalId: 'product',
   src: 'wapro',
   name: 'Product',
   imgSrc: null,
   tax: 23,
   stock: 10,
   syncedAt: null,
};

/** Three pieces at 20.00 of an offer linked to a product. */
export const item = (
   title: string,
   overrides: Partial<FullPosition> = {},
): FullPosition => ({
   id: title,
   orderId: 'order',
   kind: 'PRODUCT',
   offerId: `offer-${title}`,
   deliveryMethodId: null,
   externalId: title,
   title,
   imgSrc: null,
   quantity: 3,
   unitPrice: 2000,
   removedQuantity: 0,
   restoredQuantity: 0,
   sourceQuantity: 3,
   chargedQuantity: null,
   returnedQuantity: 0,
   deliveryMethod: null,
   offer: {
      id: `offer-${title}`,
      channelId: 'channel',
      externalId: title,
      title,
      imgSrc: null,
      approved: true,
      items: [
         {
            offerId: `offer-${title}`,
            productId: product.id,
            quantity: 1,
            product,
         },
      ],
   },
   ...dates,
   ...overrides,
});

/** The same, but nobody linked its offer to a product yet. */
export function unlinkedItem(
   title: string,
   overrides: Partial<FullPosition> = {},
): FullPosition {
   const position = item(title, overrides);

   return {
      ...position,
      offer: position.offer && { ...position.offer, items: [] },
   };
}

export const delivery = (
   unitPrice: number,
   linked: Product | null = product,
): FullPosition => ({
   ...item('Courier'),
   kind: 'DELIVERY',
   offerId: null,
   offer: null,
   deliveryMethodId: 'courier',
   deliveryMethod: {
      id: 'courier',
      channelId: 'channel',
      externalId: 'courier',
      name: 'Courier',
      productId: linked?.id ?? null,
      product: linked,
      ...dates,
   },
   quantity: 1,
   sourceQuantity: null,
   unitPrice,
});

export const buyer = (
   overrides: Partial<FullOrder['buyer']> = {},
): FullOrder['buyer'] => ({
   id: 'contact',
   firstName: 'Anna',
   lastName: 'Nowak',
   companyName: null,
   email: null,
   phoneNumber: null,
   addressId: null,
   address: null,
   ...dates,
   ...overrides,
});

type Fulfillment = NonNullable<FullOrder['fulfillment']>;

export const shipping = (status: Fulfillment['status']): Fulfillment => ({
   id: 'fulfillment',
   orderId: 'order',
   status,
   channelStatus: null,
   pushNeededAt: null,
   recipientId: 'contact',
   recipient: buyer(),
   deliveryMethodId: 'courier',
   deliveryMethod: {
      id: 'courier',
      channelId: 'channel',
      externalId: 'courier',
      name: 'Courier',
      productId: null,
      ...dates,
   },
   pickupPointId: null,
   pickupPoint: null,
   packages: 1,
   shippedAt: null,
   deliveredAt: null,
   returnedAt: null,
   cancelledAt: null,
   ...dates,
});

/** A parcel with some pieces of one position, valid unless it's marked. */
export const parcel = (
   positionId: string,
   quantity: number,
   markedAt: Date | null = null,
): FullOrder['shipments'][number] => ({
   id: `parcel-${positionId}`,
   orderId: 'order',
   externalId: `parcel-${positionId}`,
   items: [
      {
         id: `held-${positionId}`,
         shipmentId: `parcel-${positionId}`,
         positionId,
         channelQuantity: quantity,
         staffQuantity: null,
      },
   ],
   trackingNumbers: [
      {
         id: `number-${positionId}`,
         shipmentId: `parcel-${positionId}`,
         number: 'TRACK-1',
         carrier: 'INPOST',
         source: 'CHANNEL',
         onChannel: true,
         markedAt,
         markedBy: markedAt && 'STAFF',
         ...dates,
      },
   ],
   ...dates,
});

export const failure = (
   dismissedAt: Date | null = null,
): NonNullable<FullOrder['importFailure']> => ({
   id: 'failure',
   channelId: 'channel',
   externalId: 'external',
   reason: 'The total is wrong.',
   dismissedAt,
   dismissWindow: null,
   ...dates,
});

/** Fetched again until the moment. null = without an end. */
export const tracked = (
   until: Date | null = null,
): NonNullable<FullOrder['trackedOrder']> => ({
   id: 'tracked',
   channelId: 'channel',
   externalId: 'external',
   orderId: 'order',
   sourceUpdatedAt: PLACED_AT,
   until,
   window: null,
   ...dates,
});

/** A tracked, pending order of three mugs and a delivery for 10.00. */
export const pendingOrder = (
   overrides: Partial<FullOrder> = {},
): FullOrder => ({
   id: 'order',
   channelId: 'channel',
   channel: { id: 'channel', type: 'ALLEGRO', name: 'main' },
   externalId: 'external',
   status: 'PENDING',
   requiredDocumentType: 'RECEIPT',
   documentTypeSetByStaff: false,
   paymentType: 'PREPAID',
   buyerId: 'contact',
   buyer: buyer(),
   buyerExternalId: null,
   total: 7000,
   buyerNote: null,
   sellerNote: null,
   placedAt: PLACED_AT,
   sourceUpdatedAt: CHANGED_AT,
   recordedAt: null,
   cancelledAt: null,
   cancelledBy: null,
   buyerCancellation: null,
   sourceCancelledAt: null,
   sellerCancellation: null,
   positions: [item('Mug'), delivery(1000)],
   payments: [],
   fulfillment: shipping('READY'),
   receipt: null,
   invoice: null,
   importFailure: null,
   trackedOrder: tracked(),
   shipments: [],
   refunds: [],
   ...dates,
   ...overrides,
});

/** The same, recorded: the buyer was charged for everything it had left. */
export function recordedOrder(overrides: Partial<FullOrder> = {}): FullOrder {
   const order = pendingOrder({
      status: 'RECORDED',
      recordedAt: RECORDED_AT,
      ...overrides,
   });

   return {
      ...order,
      positions: order.positions.map((position) => ({
         ...position,
         chargedQuantity: position.quantity - position.removedQuantity,
      })),
   };
}
