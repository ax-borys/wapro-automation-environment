import { apiResponseRawOffersSchema } from '../offer';
import * as v from 'valibot';
import { fetchWithValidation } from '../../core';
import { store } from '../../store/store';
import { assertStore } from '../../assertions';

export type QueryParams = {
   'publication.status'?: 'INACTIVE' | 'ACTIVE' | 'ACTIVATING' | 'ENDED';
   limit?: string;
   offset?: string;
   'offer.id'?: Array<string>;
};

type ApiResponseRawOffer = v.InferOutput<typeof apiResponseRawOffersSchema>;

const buildQueryParams = (queryParams: QueryParams): URLSearchParams => {
   const params = new URLSearchParams();

   for (const [key, value] of Object.entries(queryParams) as Array<
      [keyof QueryParams, QueryParams[keyof QueryParams]]
   >) {
      if (value === undefined) {
         continue;
      }

      if (Array.isArray(value)) {
         for (const item of value) {
            params.append(key, item);
         }
      } else {
         params.append(key, value);
      }
   }

   return params;
};

export async function fetchOffers(
   accessToken: string,
   queryParams?: QueryParams,
): Promise<ApiResponseRawOffer> {
   assertStore(store);

   const { userAgent } = store.getState();
   const params = queryParams ? buildQueryParams(queryParams) : '';
   const url = `https://api.allegro.pl/sale/offers?${params.toString()}`;

   const result = await fetchWithValidation(
      apiResponseRawOffersSchema,
      v.any(),
      url,
      {
         headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.allegro.public.v1+json',
            'Content-Type': 'application/vnd.allegro.public.v1+json',
            'User-Agent': userAgent,
         },
      },
      'Failed to obtain offers.',
   );

   return result;
}
