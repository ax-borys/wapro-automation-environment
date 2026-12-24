import { uniqueBy } from '@wae/lib';
import { create } from 'zustand';
import { createLatest } from '@/lib/latest';
import type { LinkedProduct, OfferModel } from './api';

type OffersStore = {
   /** null = not loaded yet. */
   offers: Array<OfferModel> | null;
   setOffers: (offers: Array<OfferModel>) => void;
   /**
    * Takes over the offers of loaded orders: known ones and new ones. An empty
    * store stays empty: a few offers aren't all of them.
    */
   addOffers: (offers: Array<OfferModel>) => void;
   setItems: (id: OfferModel['id'], items: Array<LinkedProduct>) => void;
};

/** Which products of an offer are the latest: loaded, or linked here. */
export const latestOfferItems = createLatest<Array<LinkedProduct>>();

export const useOffersStore = create<OffersStore>()((set) => ({
   offers: null,
   setOffers: (offers) => set({ offers }),
   addOffers: (added) =>
      set(({ offers }) => ({
         offers: offers && uniqueBy([...offers, ...added], ({ id }) => id),
      })),
   setItems: (id, items) =>
      set(({ offers }) => ({
         offers:
            offers?.map((offer) =>
               offer.id === id ? { ...offer, items } : offer,
            ) ?? null,
      })),
}));
