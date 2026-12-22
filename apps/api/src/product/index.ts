import { getAllProducts } from '@wae/offer';
import type { ApiResponse } from '@wae/contract';
import { Hono } from 'hono';

import * as wapro from '@wae/wapro';
import * as v from 'valibot';
import { syncProducts, syncProductsInputSchema } from '@wae/product';
import { db } from '@wae/db';

export const product = new Hono().get('/', async (c) => {
   const waproProducts = await wapro.getProducts();

   // Checked by syncProductsInputSchema below (e.g. tax must be 0, 8 or 23).
   const syncProductsInput = waproProducts.map((product) => ({
      externalId: String(product.id),
      src: 'wapro',
      name: product.name,
      imgSrc: 'absent',
      tax: Number(product.tax),
      stock: product.stock,
   }));

   const validatedSyncProductsInput = v.parse(
      syncProductsInputSchema,
      syncProductsInput,
   );

   await db.transaction((tx) =>
      syncProducts(tx, validatedSyncProductsInput, { scope: ['wapro'] }),
   );

   const products = await db.transaction((tx) => getAllProducts(tx));

   return c.json<ApiResponse<typeof products>>({
      data: products,
      error: null,
   });
});
