import * as v from 'valibot';
import { fetchWithValidation } from '../../core';
import { orderFulfillmentSchema } from '../schema';
import type { RawOrder } from '../types';
import type { AuthOptions } from './headers';
import { allegroHeaders } from './headers';

/** One order's shipping status, as it is on Allegro now. */
export async function fetchFulfillmentStatus(
   auth: AuthOptions,
   orderId: string,
): Promise<RawOrder['fulfillment']['status']> {
   const { fulfillment } = await fetchWithValidation(
      orderFulfillmentSchema,
      v.any(),
      `https://api.allegro.pl/order/checkout-forms/${encodeURIComponent(orderId)}`,
      { headers: allegroHeaders(auth) },
      'Failed to obtain the shipping status.',
   );

   return fulfillment.status;
}
