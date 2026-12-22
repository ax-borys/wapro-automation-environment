import { create } from 'zustand';
import type { LinkedProduct, OfferModel } from './api';

type OffersStore = {
   /** null = not loaded yet. */
   offers: Array<OfferModel> | null;
   setOffers: (offers: Array<OfferModel>) => void;
   setItems: (id: OfferModel['id'], items: Array<LinkedProduct>) => void;
};

export const useOffersStore = create<OffersStore>()((set) => ({
   offers: null,
   setOffers: (offers) => set({ offers }),
   setItems: (id, items) =>
      set(({ offers }) => ({
         offers:
            offers?.map((offer) =>
               offer.id === id ? { ...offer, items } : offer,
            ) ?? null,
      })),
}));
