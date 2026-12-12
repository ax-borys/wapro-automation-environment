import { useEffect, useEffectEvent } from 'react';
import { useError } from '@/entities/error';
import { fetchAllOffersWithItems } from '../fetch-offers-with-items';
import { useOffersStore } from '../offer.store';
import { normilizeItems } from '../normilize';

/** Loads all offers into the store once, then calls `cb`. */
export function useGetAndStoreOffers(cb?: () => void) {
   const { addMany } = useOffersStore();
   const { raiseError } = useError();

   const onLoaded = useEffectEvent(
      (offers: Awaited<ReturnType<typeof fetchAllOffersWithItems>>) => {
         addMany(
            offers.map((offer) => ({
               ...offer,
               items: normilizeItems(offer.items),
            })),
         );
         cb?.();
      },
   );

   useEffect(() => {
      fetchAllOffersWithItems().then(onLoaded, raiseError);
   }, [raiseError]);
}
