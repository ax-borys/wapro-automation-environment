import type { Offer, Product } from '@wae/contract';
import type { Tx } from '@wae/db';

export type GetAllOffersWithItemsOutput = Array<
   Offer & {
      items: Array<Product & { quantity: number }>;
   }
>;

/** Every offer with its linked products, each with the quantity from its link. */
export async function getAllOffersWithItems(
   tx: Tx,
): Promise<GetAllOffersWithItemsOutput> {
   const offers = await tx.query.offersTable.findMany({
      with: { items: { with: { product: true } } },
   });

   return offers.map(({ items, ...offer }) => ({
      ...offer,
      items: items.map(({ product, quantity }) => ({ ...product, quantity })),
   }));
}
