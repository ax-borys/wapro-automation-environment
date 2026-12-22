import * as v from 'valibot';
import { fetchWithValidation } from '../../core';
import { orderShipmentsSchema } from '../schema';
import type { RawShipment } from '../types';
import type { AuthOptions } from './headers';
import { allegroHeaders } from './headers';

/** One order's parcels. Allegro allows 50 of these requests a second. */
export async function fetchShipments(
   auth: AuthOptions,
   orderId: string,
): Promise<Array<RawShipment>> {
   const { shipments } = await fetchWithValidation(
      orderShipmentsSchema,
      v.any(),
      `https://api.allegro.pl/order/checkout-forms/${encodeURIComponent(orderId)}/shipments`,
      { headers: allegroHeaders(auth) },
      'Failed to obtain shipments.',
   );

   return shipments;
}
