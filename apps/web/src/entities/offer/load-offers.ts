import { useOrdersStore } from '@/entities/order/orders.store';
import { nextMoment } from '@/lib/latest';
import type { LinkedProduct } from './api';
import { fetchOffers, linkProducts } from './api';
import {
   latestOfferItems,
   latestOfferList,
   offersAddedSince,
   useOffersStore,
} from './offer.store';

/** Loads all offers, their products also into every order that has them. */
export async function loadOffers(): Promise<void> {
   const askedAt = nextMoment();
   const loaded = await fetchOffers();
   const offers = loaded.map((offer) => ({
      ...offer,
      items: latestOfferItems.load(offer.id, offer.items, askedAt),
   }));

   if (latestOfferList.show(askedAt)) {
      const known = new Set(offers.map(({ id }) => id));
      const added = offersAddedSince(askedAt).filter(({ id }) => !known.has(id));

      useOffersStore.getState().setOffers([...offers, ...added]);
   }

   useOrdersStore.getState().setOfferItems(offers);
}

/** Saves an offer's products, and shows them in every order that has it. */
export async function linkOffer(
   offerId: string,
   products: Array<LinkedProduct>,
): Promise<void> {
   await linkProducts({
      offerId,
      items: products.map(({ id, quantity }) => ({ productId: id, quantity })),
   });

   latestOfferItems.change(offerId, products);
   useOffersStore.getState().setItems(offerId, products);
   useOrdersStore.getState().setOfferItems([{ id: offerId, items: products }]);
}
