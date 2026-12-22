import { useOrdersStore } from '@/entities/order/orders.store';
import type { LinkedProduct } from '../api';
import { linkProducts } from '../api';
import { useOffersStore } from '../offer.store';

/** Saves an offer's products, also in every order on screen that has it. */
export function useLinkProducts() {
   const setItems = useOffersStore((s) => s.setItems);
   const setOfferItems = useOrdersStore((s) => s.setOfferItems);

   return async (offerId: string, products: Array<LinkedProduct>) => {
      await linkProducts({
         offerId,
         items: products.map(({ id, quantity }) => ({
            productId: id,
            quantity,
         })),
      });
      setItems(offerId, products);
      setOfferItems(offerId, products);
   };
}
