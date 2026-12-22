import { assignKey, objectKeys } from '@wae/lib';
import type { Product, ProductInput } from '@wae/contract';

export type DifferableProduct = Partial<ProductInput>;
export type ProductDifference = DifferableProduct;
export type DiffProductsResult = {
   difference: ProductDifference;
   isDifferent: boolean;
};

export function diffProducts(
   differableProduct: DifferableProduct,
   storedProduct: Product,
): DiffProductsResult {
   const diff: ProductDifference = {};

   for (const key of objectKeys(differableProduct)) {
      const isEqual: boolean = differableProduct[key] === storedProduct[key];

      if (isEqual) {
         continue;
      }

      assignKey(diff, differableProduct, key);
   }

   return {
      isDifferent: !!Object.values(diff).length,
      difference: diff,
   };
}
