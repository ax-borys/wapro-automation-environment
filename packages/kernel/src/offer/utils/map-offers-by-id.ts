import type { Offer } from '@wae/contract';

export function mapOffersById<T extends { id: Offer['id'] }>(
   offers: Array<T>,
): Map<T['id'], T> {
   const mappedOffers = new Map<T['id'], T>();

   for (const offer of offers) {
      mappedOffers.set(offer.id, offer);
   }

   return mappedOffers;
}
