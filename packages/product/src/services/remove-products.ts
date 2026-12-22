import { itemsTable, productsTable } from '@wae/db';
import type { Item, Product } from '@wae/contract';
import type { Tx } from '@wae/db';
import { inArray } from 'drizzle-orm';

export async function removeProductsById(
   tx: Tx,
   productIdsInput: Array<Product['id']>,
): Promise<{ items: Array<Item>; products: Array<Product> }> {
   if (!productIdsInput.length) {
      return { items: [], products: [] };
   }

   const items = await tx
      .delete(itemsTable)
      .where(inArray(itemsTable.productId, productIdsInput))
      .returning();

   const products = await tx
      .delete(productsTable)
      .where(inArray(productsTable.id, productIdsInput))
      .returning();

   return { items, products };
}
