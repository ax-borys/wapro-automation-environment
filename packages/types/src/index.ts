import type { db } from '@wae/db';

export * from './domain/offer';
export * from './domain/order';
export * from './domain/receipt';
export * from './domain/customer';
export * from './domain/product';
export * from './domain/item';
export * from './domain/position';
export * from './domain/address';
export * from './domain/delivery';
export * from './domain/recipient';
export * from './domain/invoice';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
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
export * from './utils';
