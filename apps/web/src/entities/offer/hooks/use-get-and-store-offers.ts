import { useEffect, useEffectEvent, useState } from 'react';
import { useError } from '@/entities/error';
import { fetchAllOffersWithItems } from '../fetch-offers-with-items';
import { useOffersStore } from '../offer.store';
import { normilizeItems } from '../normilize';

/** Loads all offers into the store once; `isLoaded` turns true when they are stored. */
export function useGetAndStoreOffers() {
   const { addMany } = useOffersStore();
   const { raiseError } = useError();
   const [isLoaded, setIsLoaded] = useState(false);

   const onLoaded = useEffectEvent(
      (offers: Awaited<ReturnType<typeof fetchAllOffersWithItems>>) => {
         addMany(
            offers.map((offer) => ({
               ...offer,
               items: normilizeItems(offer.items),
            })),
         );
         setIsLoaded(true);
      },
   );

   useEffect(() => {
      fetchAllOffersWithItems().then(onLoaded, raiseError);
   }, [raiseError]);

   return { isLoaded };
}
