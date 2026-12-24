import { uniqueBy } from '@wae/lib';
import { create } from 'zustand';
import { createLatest, createLatestList } from '@/lib/latest';
import type { LinkedProduct, OfferModel } from './api';

type OffersStore = {
   /** null = not loaded yet. */
   offers: Array<OfferModel> | null;
   setOffers: (offers: Array<OfferModel>) => void;
   /**
    * Takes over the offers of loaded orders: known ones and new ones. An empty
    * store stays empty: a few offers aren't all of them. They're remembered for
    * a load that is running, see `offersAddedSince()`.
    */
   addOffers: (offers: Array<OfferModel>) => void;
   setItems: (id: OfferModel['id'], items: Array<LinkedProduct>) => void;
};

/** Which products of an offer are the latest: loaded, or linked here. */
export const latestOfferItems = createLatest<Array<LinkedProduct>>();

/** Which load says what offers there are. */
export const latestOfferList = createLatestList();

/** The offers that loaded orders brought. */
const addedOffers = createLatest<OfferModel>();

/**
 * The offers that orders brought since the moment, with their latest products.
 * A list asked for then may not have them yet.
 */
export const offersAddedSince = (moment: number): Array<OfferModel> =>
   addedOffers.changedSince(moment).flatMap((id) => {
      const offer = addedOffers.get(id);

      return offer
         ? [{ ...offer, items: latestOfferItems.get(id) ?? offer.items }]
         : [];
   });

export const useOffersStore = create<OffersStore>()((set) => ({
   offers: null,
   setOffers: (offers) => set({ offers }),
   addOffers: (added) => {
      added.forEach((offer) => addedOffers.change(offer.id, offer));
      set(({ offers }) => ({
         offers: offers && uniqueBy([...offers, ...added], ({ id }) => id),
      }));
   },
   setItems: (id, items) =>
      set(({ offers }) => ({
         offers:
            offers?.map((offer) =>
               offer.id === id ? { ...offer, items } : offer,
            ) ?? null,
      })),
}));
