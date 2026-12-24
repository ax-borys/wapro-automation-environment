import { fetchOffers } from '../api';
import { mapOffer } from '../mappers/map-offer';
import { obtainAccessToken } from '../../auth';
import type { SellerAccount } from '../../auth/utils/seller-account';
import type { Offer } from '../types';

// Keeps the query string short; Allegro allows up to 1000 offers per page.
const OFFER_IDS_PER_REQUEST = 100;

/**
 * Fetches the given offers from one seller account. Offers in an account's orders
 * always belong to that account, so other accounts never need to be asked.
 */
export async function getOffersById(
   account: SellerAccount,
   offerIds: Array<string>,
): Promise<Array<Offer>> {
   const uniqueIds = [...new Set(offerIds)];

   if (!uniqueIds.length) {
      return [];
   }

   const accessToken = await obtainAccessToken(account);
   const offers: Array<Offer> = [];

   for (let i = 0; i < uniqueIds.length; i += OFFER_IDS_PER_REQUEST) {
      const response = await fetchOffers(accessToken, {
         limit: '1000',
         'offer.id': uniqueIds.slice(i, i + OFFER_IDS_PER_REQUEST),
      });

      offers.push(...response.offers.flatMap((offer) => mapOffer(offer) ?? []));
   }

   return offers;
}
