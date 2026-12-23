import type { FullPosition, Order, RecordingCopy } from '@wae/contract';
import { formatGrosze } from '@wae/lib';
import { leftQuantity } from './parcels';

/** What recording follows from. A FullOrder fits. */
type RecordingFacts = Pick<
   Order,
   'id' | 'requiredDocumentType' | 'paymentType' | 'total'
> & { positions: Array<FullPosition> };

function productsOf({ offer, deliveryMethod }: FullPosition) {
   if (offer) {
      return offer.items
         .map(({ productId, quantity }) => ({ productId, quantity }))
         .sort((a, b) => (a.productId < b.productId ? -1 : 1));
   }

   return deliveryMethod?.productId
      ? [{ productId: deliveryMethod.productId, quantity: 1 }]
      : [];
}

/** The web app sends it from what it shows, WAE makes its own and compares. */
export const recordingCopyOf = (order: RecordingFacts): RecordingCopy => ({
   orderId: order.id,
   documentType: order.requiredDocumentType,
   paymentType: order.paymentType,
   total: order.total,
   positions: order.positions.map((position) => ({
      positionId: position.id,
      title: position.title,
      quantity: leftQuantity(position),
      unitPrice: position.unitPrice,
      products: productsOf(position),
   })),
});

type CopiedPosition = RecordingCopy['positions'][number];

function positionDifferences(
   seen: CopiedPosition | undefined,
   now: CopiedPosition | undefined,
): Array<string> {
   const title = now?.title ?? seen?.title;
   const quantity = { seen: seen?.quantity ?? 0, now: now?.quantity ?? 0 };

   if (quantity.seen !== quantity.now) {
      const items = quantity.now === 1 ? 'item' : 'items';

      return [`${title}: ${quantity.now} ${items}, not ${quantity.seen}`];
   }

   if (!seen || !now) {
      return [];
   }

   return [
      ...(seen.unitPrice === now.unitPrice
         ? []
         : [
              `${title} costs ${formatGrosze(now.unitPrice)}, ` +
                 `not ${formatGrosze(seen.unitPrice)}`,
           ]),
      ...(JSON.stringify(seen.products) === JSON.stringify(now.products)
         ? []
         : [`${title} is linked to other products`]),
   ];
}

const findPosition = (copy: RecordingCopy, id: string) =>
   copy.positions.find((p) => p.positionId === id);

/** What changed since staff saw the order, in words. Empty = nothing. */
export function recordingDifferences(
   seen: RecordingCopy,
   now: RecordingCopy,
): Array<string> {
   const ids = new Set(
      [...now.positions, ...seen.positions].map((p) => p.positionId),
   );
   return [
      ...(seen.documentType === now.documentType
         ? []
         : [`it needs ${now.documentType}, not ${seen.documentType}`]),
      ...(seen.paymentType === now.paymentType
         ? []
         : [`it is ${now.paymentType}, not ${seen.paymentType}`]),
      ...[...ids].flatMap((id) =>
         positionDifferences(findPosition(seen, id), findPosition(now, id)),
      ),
      ...(seen.total === now.total
         ? []
         : [
              `the total is ${formatGrosze(now.total)}, ` +
                 `not ${formatGrosze(seen.total)}`,
           ]),
   ];
}
