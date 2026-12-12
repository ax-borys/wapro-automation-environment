import type { QueryParams } from '../api/fetch-offers';
import { fetchOffers } from '../api/fetch-offers';
import { obtainAccessToken } from '../../auth';
import { mapOffer } from '../mappers/map-offer';
import type { Offer } from '../types';
import { store } from '../../store/store';

function customDeliveryOffer(): Offer {
   return {
      externalId: 'delivery',
      src: 'allegro',
      imgSrc: 'placeholder',
      title: 'Delivery',
   };
}

export async function getAllOffers(): Promise<Array<Offer>> {
   const { getUserNamesList } = store.getState();

   const offers: Array<Offer> = [];

   const retrieveUserOffers = async (
      userName: string,
   ): Promise<Array<Offer>> => {
      const accessToken = await obtainAccessToken(userName);

      const queryParams: QueryParams = {
         limit: '1000',
      };

      const response = await fetchOffers(accessToken, queryParams);
      return response.offers.map(mapOffer);
   };

   for (const userName of getUserNamesList()) {
      const userOffers = await retrieveUserOffers(userName);

      userOffers.forEach((offer) => offers.push(offer));
   }

   offers.push(customDeliveryOffer());

   return offers;
}
