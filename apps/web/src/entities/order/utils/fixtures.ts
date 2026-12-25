import type { FullOrder, Product } from '@wae/contract';
import type { OrderModel, PositionModel } from '../types';

const at = new Date('2026-12-01T10:00:00Z');
const dates = { createdAt: at, updatedAt: at };

export const product = (id: string, tax: Product['tax'] = 23): Product => ({
   id,
   externalId: id,
   src: 'wapro',
   name: id,
   imgSrc: null,
   tax,
   stock: 10,
   syncedAt: null,
});

/** Two items at 20.00, linked to one product with 23% VAT. */
export const item = (
   id: string,
   overrides: Partial<PositionModel> = {},
   products: Array<Product> = [product('mug')],
): PositionModel => ({
   id,
   orderId: 'order',
   kind: 'PRODUCT',
   offerId: `offer-${id}`,
   deliveryMethodId: null,
   externalId: id,
   title: id,
   imgSrc: null,
   quantity: 2,
   unitPrice: 2000,
   removedQuantity: 0,
   restoredQuantity: 0,
   sourceQuantity: 2,
   chargedQuantity: null,
   returnedQuantity: 0,
   deliveryMethod: null,
   offer: {
      id: `offer-${id}`,
      channelId: 'channel',
      externalId: id,
      title: id,
      imgSrc: 'https://a.allegroimg.com/s128b/1.jpg',
      approved: true,
      items: products.map((linked) => ({
         offerId: `offer-${id}`,
         productId: linked.id,
         quantity: 1,
         product: linked,
      })),
   },
   ...dates,
   ...overrides,
});

export const delivery = (
   unitPrice: number,
   linked: Product | null = product('delivery'),
): PositionModel => ({
   ...item('delivery'),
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

export const shipment = (): FullOrder['shipments'][number] => ({
   id: 'parcel',
   orderId: 'order',
   externalId: 'parcel',
   trackingNumbers: [],
   items: [],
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

type Fulfillment = NonNullable<FullOrder['fulfillment']>;

const contact: FullOrder['buyer'] = {
   id: 'contact',
   firstName: 'Ann',
   lastName: 'Lee',
   companyName: null,
   email: null,
   phoneNumber: null,
   addressId: null,
   address: null,
   ...dates,
};

export const shipping = (status: Fulfillment['status']): Fulfillment => ({
   id: 'fulfillment',
   orderId: 'order',
   status,
   channelStatus: null,
   pushNeededAt: null,
   recipientId: 'contact',
   recipient: contact,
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

/** A paid order of two mugs and a delivery for 10.00: 50.00. */
export const fullOrder = (overrides: Partial<FullOrder> = {}): FullOrder => ({
   id: 'order',
   channelId: 'channel',
   channel: { id: 'channel', type: 'ALLEGRO', name: 'main' },
   externalId: 'external',
   status: 'PENDING',
   requiredDocumentType: 'RECEIPT',
   documentTypeSetByStaff: false,
   paymentType: 'PREPAID',
   buyerId: 'contact',
   buyer: contact,
   buyerExternalId: null,
   total: 5000,
   buyerNote: null,
   sellerNote: null,
   placedAt: at,
   sourceUpdatedAt: at,
   recordedAt: null,
   cancelledAt: null,
   cancelledBy: null,
   buyerCancellation: null,
   sourceCancelledAt: null,
   sellerCancellation: null,
   positions: [item('mug'), delivery(1000)],
   payments: [
      {
         id: 'payment',
         orderId: 'order',
         externalId: null,
         status: 'PAID',
         amount: 5000,
         paidAt: at,
         cancelledAt: null,
         ...dates,
      },
   ],
   fulfillment: shipping('READY'),
   receipt: null,
   invoice: null,
   importFailure: null,
   trackedOrder: null,
   shipments: [],
   refunds: [],
   ...dates,
   ...overrides,
});

export const orderModel = (
   original: FullOrder,
   overrides: Partial<OrderModel> = {},
): OrderModel => ({
   id: original.id,
   original,
   draft: { fiscalNumber: null, invoiceNumber: null, receiptNumber: null },
   isRecording: false,
   isSelected: false,
   ...overrides,
});
