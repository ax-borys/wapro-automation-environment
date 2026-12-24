import { useEffect } from 'react';
import { useError } from '@/entities/error';
import { loadOffers } from '../load-offers';
import { useOffersStore } from '../offer.store';

/** All offers, loaded when the page opens. null while loading. */
export function useOffers() {
   const offers = useOffersStore((s) => s.offers);
   const { raiseError } = useError();

   useEffect(() => {
      loadOffers().catch(raiseError);
   }, [raiseError]);

   return offers;
}
