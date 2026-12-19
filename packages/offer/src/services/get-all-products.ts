import { db, productsTable } from '@wae/db';
import type { Product } from '../schemas';

export async function getAllProducts(): Promise<Array<Product>> {
   const products = await db.select().from(productsTable);

   return products;
}
