import type { Product } from '@wae/contract';
import type { Tx } from '@wae/db';
import { productsTable } from '@wae/db';

export async function getAllProducts(tx: Tx): Promise<Array<Product>> {
   return tx.select().from(productsTable);
}
