import type { OfferModel, ProductModel } from './offer.store';

export const normilizeOffers: (
   offersArr: Array<OfferModel>,
) => Record<OfferModel['id'], OfferModel> = (
   offersArr: Array<OfferModel>,
): Record<OfferModel['id'], OfferModel> => {
   const offers: Record<OfferModel['id'], OfferModel> = {};

   offersArr.forEach((offer) => (offers[offer.id] = offer));

   return offers;
};

export const normilizeItems: (
   itemsArr: Array<ProductModel>,
) => Record<ProductModel['id'], ProductModel> = (itemsArr) => {
   const items: Record<ProductModel['id'], ProductModel> = {};

   itemsArr.forEach((item) => (items[item.id] = item));

   return items;
};
