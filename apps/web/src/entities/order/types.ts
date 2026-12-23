import type { FullOrder } from '@wae/contract';

export type OrderModel = {
   id: FullOrder['id'];
   /** The order as the API sent it last. */
   original: FullOrder;
   /** Typed by staff, sent when the order is recorded. */
   draft: {
      /** As printed on the receipt, e.g. "W048213". */
      fiscalNumber: string | null;
      invoiceNumber: string | null;
      /** Of a receipt staff made in WAPRO; null = WAE creates one. */
      receiptNumber: string | null;
   };
   isRecording: boolean;
   isSelected: boolean;
};

export type PositionModel = FullOrder['positions'][number];
export type ShipmentModel = FullOrder['shipments'][number];
export type TrackingNumber = ShipmentModel['trackingNumbers'][number];
