import { isRefundNeeded, recordBlocker } from '@wae/kernel';
import type { OrderModel } from '../types';
import { isMissingProduct } from './position-products';

/** What an order needs next, from the seller's point of view. */
export type OrderStage =
   | 'cancelled'
   /** The channel's last change couldn't be saved: our copy is outdated. */
   | 'outdated'
   /** The channel removed every item. */
   | 'empty'
   /** Shipping is on hold. */
   | 'on-hold'
   /** An offer or the delivery isn't linked to a WAPRO product. */
   | 'unlinked'
   /** Waiting for the fiscal, receipt or invoice number. */
   | 'needs-number'
   | 'ready'
   | 'recording'
   | 'recorded'
   /** The channel cancelled items of a recorded order: staff confirm the refund. */
   | 'refund-needed'
   | 'partially-refunded'
   | 'refunded';

type StageOrder = Pick<OrderModel, 'original' | 'draft' | 'isRecording'>;

function pendingStage({
   original,
   draft,
   isRecording,
}: StageOrder): OrderStage {
   if (isRecording) {
      return 'recording';
   }

   const blocker = recordBlocker(original);

   if (blocker) {
      return blocker;
   }

   const isInvoice = original.requiredDocumentType === 'INVOICE';
   const isMadeInWapro = !isInvoice && draft.receiptNumber !== null;

   // Only a receipt WAE creates needs the products.
   if (!isMadeInWapro && original.positions.some(isMissingProduct)) {
      return 'unlinked';
   }

   if (isInvoice) {
      return draft.invoiceNumber ? 'ready' : 'needs-number';
   }

   return draft.fiscalNumber && draft.receiptNumber !== ''
      ? 'ready'
      : 'needs-number';
}

export function getOrderStage(order: StageOrder): OrderStage {
   const { original } = order;

   switch (original.status) {
      case 'PENDING':
         return pendingStage(order);
      case 'CANCELLED':
         return 'cancelled';
      case 'REFUNDED':
         return 'refunded';
      case 'RECORDED':
         return isRefundNeeded(original) ? 'refund-needed' : 'recorded';
      case 'PARTIALLY_REFUNDED':
         return isRefundNeeded(original)
            ? 'refund-needed'
            : 'partially-refunded';
   }
}
