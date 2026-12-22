import type { Product } from '@wae/contract';
import { refundableQuantity } from '@wae/kernel';
import type { PositionModel } from '../types';

/** The WAPRO products one piece of the position is recorded as. */
export function productsOfPosition({
   offer,
   deliveryMethod,
}: Pick<PositionModel, 'offer' | 'deliveryMethod'>): Array<{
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

/** How many pieces the buyer is charged for: frozen once it's recorded. */
export const chargedQuantityOf = (position: PositionModel): number =>
   position.chargedQuantity ?? refundableQuantity(position);

/** Whether the position is, or would be, on the receipt. A free delivery isn't. */
export const isOnReceipt = (position: PositionModel) =>
   chargedQuantityOf(position) > 0 &&
   (position.kind === 'PRODUCT' || position.unitPrice > 0);

/** Has to be linked to a product before the order can be recorded. */
export const isMissingProduct = (position: PositionModel) =>
   isOnReceipt(position) && productsOfPosition(position).length === 0;

export type PositionVat =
   | { type: 'single'; rate: Product['tax'] }
   | { type: 'mixed'; rates: Array<Product['tax']> }
   /** No linked products yet, so the rate isn't known. */
   | { type: 'unknown' };

export function vatOfPosition(position: PositionModel): PositionVat {
   const rates = [
      ...new Set(productsOfPosition(position).map((i) => i.product.tax)),
   ];

   if (!rates.length) {
      return { type: 'unknown' };
   }

   return rates.length === 1
      ? { type: 'single', rate: rates[0] }
      : { type: 'mixed', rates };
}
