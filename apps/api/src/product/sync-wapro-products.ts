import { db } from '@wae/db';
import { syncProducts, syncProductsInputSchema } from '@wae/product';
import { getProducts } from '@wae/wapro';
import * as v from 'valibot';

/** Copies WAPRO's products: new ones, changed ones, and removes the rest. */
export async function syncWaproProducts(): Promise<void> {
   const products = (await getProducts()).map((product) => ({
      externalId: String(product.id),
      src: 'wapro',
      name: product.name,
      imgSrc: 'absent',
      tax: Number(product.tax),
      stock: product.stock,
   }));
   // Checks e.g. that the tax is 0, 8 or 23.
   const input = v.parse(syncProductsInputSchema, products);

   await db.transaction((tx) => syncProducts(tx, input, { scope: ['wapro'] }));
}
