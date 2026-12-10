import { fetchOffers, QueryParams } from '../api';
import { mapOffer } from '../mappers/map-offer';
import { obtainAccessToken } from '../../auth/services/obtain-auth-tokens.mock';
import { store } from '../../store/store';
import { Offer } from '../types';

export async function getOffersById(offerIds: string[]): Promise<Offer[]> {
   const { getUserNamesList } = store.getState();

   const queryParams: QueryParams = {
      limit: '1000',
      'offer.id': offerIds,
   };

   const offers: Offer[] = [];

   const retrieveUserOffers = async (
      userName: string,
      query: QueryParams,
   ): Promise<Offer[]> => {
      let accessToken = await obtainAccessToken(userName);

      const response = await fetchOffers(accessToken, query);
      return response.offers.map(mapOffer);
   };

   for (const userName of getUserNamesList()) {
      const userOffers = await retrieveUserOffers(userName, queryParams);

      userOffers.forEach((offer) => offers.push(offer));
   }

   return offers;
}
