import { createHash } from 'node:crypto';
import type { ChannelOrder } from '@wae/types';

/**
 * Changes when the channel changes something the receipt or invoice depends on.
 * Leaves out notes, payments and shipping: those may change after recording.
 */
export function fingerprint(order: ChannelOrder): string {
   const { buyer, delivery, paymentType, requiredDocumentType, total } = order;
   // The order the channel lists positions in doesn't matter.
   const positions = [...order.positions].sort((a, b) =>
      a.externalId < b.externalId ? -1 : 1,
   );

   return createHash('sha256')
      .update(
         JSON.stringify([
            buyer,
            positions.map((p) => [
               p.externalId,
               p.offerExternalId,
               p.quantity,
               p.unitPrice,
            ]),
            delivery.cost,
            paymentType,
            requiredDocumentType,
            total,
         ]),
      )
      .digest('hex');
}
