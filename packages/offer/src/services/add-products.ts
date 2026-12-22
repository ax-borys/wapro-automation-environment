import type { Product } from '@wae/contract';
import { productInputSchema } from '@wae/contract';
import type { Tx } from '@wae/db';
import { productsTable } from '@wae/db';
import { conflict } from '@wae/error';
import { diffProducts, mapBySrcExternalId } from '@wae/kernel';
import { inArray } from 'drizzle-orm';
import * as v from 'valibot';

export const addProductsInputSchema = v.pipe(
   v.array(productInputSchema),
   v.nonEmpty(),
);

export type AddProductsInput = v.InferOutput<typeof addProductsInputSchema>;

/**
 * Adds products of an ERP. One that exists with the same data is given back
 * as saved, with its own id; syncProducts() of @wae/product changes them.
 */
export async function addProducts(
   tx: Tx,
   input: AddProductsInput,
): Promise<Array<Product>> {
   await tx.insert(productsTable).values(input).onConflictDoNothing();

   const [stored, keyOf] = mapBySrcExternalId(
      await tx
         .select()
         .from(productsTable)
         .where(
            inArray(
               productsTable.externalId,
               input.map((product) => product.externalId),
            ),
         ),
   );
   const products = new Map<string, Product>();

   for (const { id: _, ...product } of input) {
      const saved = stored.get(keyOf(product.src, product.externalId));

      if (!saved || diffProducts(product, saved).isDifferent) {
         throw conflict(
            `Product ${product.externalId} of ${product.src} exists already ` +
               'with different data.',
         );
      }

      products.set(saved.id, saved);
   }

   return [...products.values()];
}
