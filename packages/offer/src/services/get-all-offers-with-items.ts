import type { Offer } from '../schemas';
import { db, itemsTable } from '@wae/db';
import { and, inArray } from 'drizzle-orm';
import type { Product } from '@wae/types';

export type GetAllOffersWithItemsOutput = Array<
   Offer & {
      items: Array<Product & { quantity: number }>;
   }
>;
export async function getAllOffersWithItems(): Promise<GetAllOffersWithItemsOutput> {
   const offersWithItems = await db.query.offersTable.findMany({
      with: {
         products: true,
      },
   });

   const items = await db
      .select()
      .from(itemsTable)
      .where(
         and(
            inArray(
               itemsTable.offerId,
               offersWithItems.map((o) => o.id),
            ),
            inArray(
               itemsTable.productId,
               offersWithItems.flatMap((o) => o.products.map((i) => i.id)),
            ),
         ),
      );

   const offersWithItemsAndQuantity = offersWithItems.map((o) => ({
      ...o,
      items: o.products.map((product) => {
         const item = items.find(
            (i) => i.offerId === o.id && i.productId === product.id,
         );
         if (!item) {
            throw new Error(
               `No item links offer ${o.id} to product ${product.id}.`,
            );
         }

         return { ...product, quantity: item.quantity };
      }),
   }));

   return offersWithItemsAndQuantity;
}
