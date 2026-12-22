import { useEffect } from 'react';
import { useError } from '@/entities/error';
import { fetchOffers } from '../api';
import { useOffersStore } from '../offer.store';

/** All offers, loaded when the page opens. null while loading. */
export function useOffers() {
   const offers = useOffersStore((s) => s.offers);
   const setOffers = useOffersStore((s) => s.setOffers);
   const { raiseError } = useError();

   useEffect(() => {
      fetchOffers().then(setOffers, raiseError);
   }, [setOffers, raiseError]);

   return offers;
}
