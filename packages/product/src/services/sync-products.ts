import { productsTable } from '@wae/db';
import { diffProducts, mapBySrcExternalId } from '@wae/kernel';
import { chunk, newId } from '@wae/lib';
import type { Product } from '@wae/contract';
import type { Tx } from '@wae/db';
import { productInputSchema, productSchema } from '@wae/contract';
import { eq, inArray } from 'drizzle-orm';
import * as v from 'valibot';
import { removeProductsById } from './remove-products';

/**
 * How many new products one statement saves. SQLite allows 32,766 values in it,
 * and every column of every row is one.
 */
const INSERTED_AT_ONCE = 1000;

const syncableProductSchema = v.pick(productInputSchema, [
   'externalId',
   'src',
   'tax',
   'name',
   'stock',
   'imgSrc',
]);

export const syncProductsInputSchema = v.array(syncableProductSchema);
const syncProductsReturnSchema = v.array(productSchema);

export type SyncProductsInput = v.InferOutput<typeof syncProductsInputSchema>;
export type SyncProductsReturn = v.InferOutput<typeof syncProductsReturnSchema>;

export type SyncProductsOptions = {
   scope?: Array<Product['src']>;
};

/**
 * Copies the ERP's products: new ones, changed ones, and removes the rest of
 * its sources. Returns the first two; a new syncedAt alone isn't a change.
 */
export async function syncProducts(
   tx: Tx,
   unscopeProductsInput: SyncProductsInput,
   options?: SyncProductsOptions,
): Promise<SyncProductsReturn> {
   const scope = new Set(
      options?.scope?.length
         ? options.scope
         : unscopeProductsInput.map((productInput) => productInput.src),
   );

   if (!scope.size) {
      return [];
   }

   const productsInput = unscopeProductsInput.filter((productInput) =>
      scope.has(productInput.src),
   );

   const [productsInputByExternalId, keyOfProductsInputMap] =
      mapBySrcExternalId(productsInput);

   const syncedAt = new Date();
   const storedProducts = await tx
      .update(productsTable)
      .set({ syncedAt })
      .where(inArray(productsTable.src, [...scope]))
      .returning();

   const [updatedProducts, keyOfUpdatedProducts] = mapBySrcExternalId<Product>(
      [],
   );

   const handled: Set<string> = new Set();
   const toDelete: Set<Product['id']> = new Set();

   for (const storedProduct of storedProducts) {
      const productInput = productsInputByExternalId.get(
         keyOfProductsInputMap(storedProduct.src, storedProduct.externalId),
      );

      if (productInput) {
         const diff = diffProducts(productInput, storedProduct);

         if (diff.isDifferent) {
            const [updatedProduct] = await tx
               .update(productsTable)
               .set(diff.difference)
               .where(eq(productsTable.id, storedProduct.id))
               .returning();

            updatedProducts.set(
               keyOfUpdatedProducts(
                  updatedProduct.src,
                  updatedProduct.externalId,
               ),
               updatedProduct,
            );
         }

         handled.add(
            keyOfProductsInputMap(productInput.src, productInput.externalId),
         );
      } else {
         toDelete.add(storedProduct.id);
      }
   }

   if (toDelete.size) {
      await removeProductsById(tx, [...toDelete]);
   }

   const toInsert: SyncProductsInput = [];

   for (const productInput of productsInputByExternalId.values()) {
      if (
         handled.has(
            keyOfProductsInputMap(productInput.src, productInput.externalId),
         )
      ) {
         continue;
      }

      toInsert.push(productInput);
   }

   const createdProducts: Array<Product> = [];

   for (const batch of chunk(toInsert, INSERTED_AT_ONCE)) {
      const created = await tx
         .insert(productsTable)
         .values(
            batch.map((product) => ({ ...product, id: newId(), syncedAt })),
         )
         .returning();

      createdProducts.push(...created);
   }

   return [...updatedProducts.values(), ...createdProducts];
}
