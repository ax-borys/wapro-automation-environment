import type { OfferModel } from '../../offer';
import type { OrderModel, PositionModel } from '../types';
import { getInvoiceStatus, getReceiptStatus } from './get-document-status';

/** Where an order is in fulfilment, from the seller's point of view. */
export type OrderStage =
   | 'cancelled'
   /** An offer isn't linked to WAPRO products, so it can't be recorded. */
   | 'blocked'
   /** Waiting for the fiscal or invoice number. */
   | 'needs-number'
   | 'ready'
   | 'recording'
   | 'recorded';

type Offers = Record<OfferModel['id'], OfferModel>;

/** The live offer from the offers store, falling back to the one sent with the order. */
export const resolvePositionOffer = (
   position: PositionModel,
   offers: Offers,
): OfferModel => offers[position.offerId] ?? position.offer;

export const isPositionLinked = (position: PositionModel, offers: Offers) =>
   Object.keys(resolvePositionOffer(position, offers).items).length > 0;

export function getOrderStage(order: OrderModel, offers: Offers): OrderStage {
   if (order.original.status === 'CANCELLED') {
      return 'cancelled';
   }

   const invoice = order.requiredDocumentType === 'INVOICE';
   const status = invoice ? getInvoiceStatus(order) : getReceiptStatus(order);

   if (status === 'RECORDED') {
      return 'recorded';
   }
   if (status === 'RECORDING') {
      return 'recording';
   }

   if (order.positions.some((p) => !isPositionLinked(p, offers))) {
      return 'blocked';
   }

   const number = invoice
      ? (order.invoice.draft.number ?? order.invoice.original?.number)
      : (order.receipt.draft.fiscalNumber ??
        order.receipt.original?.fiscalNumber);

   return number ? 'ready' : 'needs-number';
}
