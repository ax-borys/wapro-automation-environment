import { db } from '@wae/db';
import { syncProducts, syncProductsInputSchema } from '@wae/product';
import { getProducts, WaproError } from '@wae/wapro';
import * as v from 'valibot';

async function copyProducts(): Promise<void> {
   const products = (await getProducts()).map((product) => ({
      externalId: String(product.id),
      src: 'wapro',
      name: product.name,
      imgSrc: 'absent',
      tax: Number(product.tax),
      stock: product.stock,
   }));

   // Copying that would delete every product and unlink every offer.
   if (!products.length) {
      throw new WaproError(
         'UNAVAILABLE',
         'WAPRO gave no products at all, so nothing was changed. Try again.',
      );
   }

   // Checks e.g. that the tax is 0, 8 or 23.
   const input = v.parse(syncProductsInputSchema, products);

   await db.transaction((tx) => syncProducts(tx, input, { scope: ['wapro'] }));
}

let running: Promise<void> | null = null;

/**
 * Copies WAPRO's products: new ones, changed ones, and removes the rest. Called
 * while it's running, e.g. by the job and the products page at once, it waits
 * for that run instead of a second one.
 */
export function syncWaproProducts(): Promise<void> {
   running ??= copyProducts().finally(() => {
      running = null;
   });

   return running;
}
