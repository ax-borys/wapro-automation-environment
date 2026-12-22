import type { rawOfferSchema } from './offer';

export { getOffersById } from './services/get-offers';
export type { Offer } from './types';

export type RawOfferSchema = typeof rawOfferSchema;
