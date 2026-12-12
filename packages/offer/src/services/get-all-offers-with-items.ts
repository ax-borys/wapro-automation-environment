import type { Offer } from '../schemas';
import { db } from '@wae/db';
import type { Product } from '@wae/types';

export type GetAllOffersWithItemsOutput = Array<
   Offer & {
      items: Array<Product & { quantity: number }>;
   }
>;

/** Every offer with its linked products, each with the quantity from its link. */
export async function getAllOffersWithItems(): Promise<GetAllOffersWithItemsOutput> {
   const offers = await db.query.offersTable.findMany({
      with: { items: { with: { product: true } } },
   });

   return offers.map(({ items, ...offer }) => ({
      ...offer,
      items: items.map(({ product, quantity }) => ({ ...product, quantity })),
   }));
}
