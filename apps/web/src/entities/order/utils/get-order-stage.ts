import { isRefundNeeded } from '@wae/kernel';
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
   /** Waiting for the fiscal or invoice number. */
   | 'needs-number'
   | 'ready'
   | 'recording'
   | 'recorded'
   /** The channel removed items of a shipped order: staff confirm the refund. */
   | 'refund-needed'
   | 'partially-refunded'
   | 'refunded';

type StageOrder = Pick<OrderModel, 'original' | 'draft' | 'isRecording'>;

function pendingStage({ original, draft, isRecording }: StageOrder): OrderStage {
   const { importFailure, fulfillment, requiredDocumentType } = original;

   if (isRecording) {
      return 'recording';
   }
   if (importFailure && importFailure.dismissedAt === null) {
      return 'outdated';
   }
   if (fulfillment?.status === 'CANCELLED') {
      return 'empty';
   }
   if (fulfillment?.status === 'SUSPENDED') {
      return 'on-hold';
   }
   if (original.positions.some(isMissingProduct)) {
      return 'unlinked';
   }

   const number =
      requiredDocumentType === 'INVOICE'
         ? draft.invoiceNumber
         : draft.fiscalNumber;

   return number ? 'ready' : 'needs-number';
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
