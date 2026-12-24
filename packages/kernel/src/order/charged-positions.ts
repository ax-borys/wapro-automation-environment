import type { FullPosition, Position, Product } from '@wae/contract';
import { leftQuantity } from './parcels';

/** The WAPRO products one piece of the position is recorded as. */
export function productsOfPosition({
   offer,
   deliveryMethod,
}: Pick<FullPosition, 'offer' | 'deliveryMethod'>): Array<{
   product: Product;
   quantity: number;
}> {
   if (offer) {
      return offer.items;
   }

   return deliveryMethod?.product
      ? [{ product: deliveryMethod.product, quantity: 1 }]
      : [];
}

type ChargedPosition = Pick<
   Position,
   'quantity' | 'removedQuantity' | 'chargedQuantity'
>;

/** How many pieces the buyer is charged for: frozen once it's recorded. */
export const chargedQuantityOf = (position: ChargedPosition): number =>
   position.chargedQuantity ?? leftQuantity(position);

/** Whether the position is, or would be, on the receipt. A free delivery isn't. */
export const isOnReceipt = (
   position: ChargedPosition & Pick<Position, 'kind' | 'unitPrice'>,
): boolean =>
   chargedQuantityOf(position) > 0 &&
   (position.kind === 'PRODUCT' || position.unitPrice > 0);

/** Has to be linked to a product before the order can be recorded. */
export const isMissingProduct = (
   position: Parameters<typeof isOnReceipt>[0] &
      Parameters<typeof productsOfPosition>[0],
): boolean =>
   isOnReceipt(position) && productsOfPosition(position).length === 0;
