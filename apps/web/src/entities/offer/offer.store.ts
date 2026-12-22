import type { Product } from '@wae/contract';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

export type ProductModel = Product & {
   quantity: number;
};

export type OfferModel = {
   id: number;
   externalId: string;
   imgSrc: string;
   title: string;
   src: string;
   active?: boolean;
   approved: boolean;
   items: Record<ProductModel['id'], ProductModel>;
};

type OffersStore = {
   offers: Record<OfferModel['id'], OfferModel>;
   add: (offer: OfferModel) => void;
   addMany: (offers: Array<OfferModel>) => void;
   remove: (id: OfferModel['id']) => void;
   replace: (offer: Partial<OfferModel>) => void;
   addItem: (id: OfferModel['id'], item: ProductModel) => void;
   removeItem: (id: OfferModel['id'], itemId: ProductModel['id']) => void;
   setItems: (
      id: OfferModel['id'],
      items: Record<ProductModel['id'], ProductModel>,
   ) => void;
};

export const useOffersStore = create<OffersStore>()(
   immer((set, get) => ({
      offers: {},
      add: (offer) =>
         set((s) => {
            if (!s.offers[offer.id]) {
               s.offers[offer.id] = offer;
            }
         }),
      addMany: (offers) =>
         set((s) => {
            if (!offers.length) {
               return;
            }

            offers.forEach((offer) => (s.offers[offer.id] = offer));
         }),
      remove: (id) =>
         set((s) => {
            delete s.offers[id];
         }),
      replace: (offer) =>
         set((s) => {
            if (!offer.id) {
               return;
            }

            const mutant = { ...s.offers[offer.id], ...offer };
            s.offers[offer.id] = mutant;
         }),
      addItem: (id, item) =>
         set((s) => {
            if (!s.offers[id].items[item.id]) {
               s.offers[id].items[item.id] = item;
            }
         }),
      setItems: (id, items) =>
         set((s) => {
            s.offers[id].items = items;
         }),
      removeItem: (id, itemId) =>
         set((s) => {
            delete s.offers[id].items[itemId];
         }),
   })),
);
