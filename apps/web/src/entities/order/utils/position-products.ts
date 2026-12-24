import type { Product } from '@wae/contract';
import { productsOfPosition } from '@wae/kernel';
import type { PositionModel } from '../types';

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
