export * from './domain/address';
export * from './domain/channel';
export * from './domain/channel-order';
export * from './domain/contact';
export * from './domain/count';
export * from './domain/delivery-method';
export * from './domain/fulfillment';
export * from './domain/id';
export * from './domain/import-failure';
export * from './domain/invoice';
export * from './domain/item';
export * from './domain/money';
export * from './domain/offer';
export * from './domain/order';
export * from './domain/payment';
export * from './domain/pickup-point';
export * from './domain/position';
export * from './domain/product';
export * from './domain/receipt';
export * from './domain/refund';
export * from './domain/shipment';
export * from './domain/tracked-order';
export * from './domain/sales-channel-adapter';
export * from './domain/statuses';

export type { WaproConfig } from './wapro-types.ts';

export type RecordReceiptWaproPosition = {
   productId: number;
   quantity: number;
   priceNetto: number;
   priceBrutto: number;
   vatCode: '23' | '8' | '0';
   discount: 0;
};

export type RecordReceiptWapro = {
   companyId: number;
   cashRegisterId: number;
   counterPartyId: number;
   userId: number;
   deposit: number;
   paymentDeadline: Date;
   paymentFormat: 'przelew' | 'gotówka' | 'pobranie' | 'przedpłata';
   pricingType: 'Brutto' | 'Netto';
   stockId: number;
   positions: Array<RecordReceiptWaproPosition>;
};

export type Mapping = {
   [key: string]: {
      offerName: string;
      products: Array<{ sid: number; quantity: number; vat: '23' | '8' | '0' }>;
   };
};

export type { ApiError, ApiResponse } from './api-contract.ts';
