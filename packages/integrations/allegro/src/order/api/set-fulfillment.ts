import { sendWithoutAnswer } from '../../core';
import type { RawOrder } from '../types';
import type { AuthOptions } from './headers';
import { allegroHeaders } from './headers';

/** Sets one order's shipping status. Allegro can't change several at once. */
export const setFulfillment = (
   auth: AuthOptions,
   orderId: string,
   status: RawOrder['fulfillment']['status'],
): Promise<void> =>
   sendWithoutAnswer(
      new Request(
         `https://api.allegro.pl/order/checkout-forms/${encodeURIComponent(orderId)}/fulfillment`,
         {
            method: 'PUT',
            headers: allegroHeaders(auth),
            body: JSON.stringify({ status }),
         },
      ),
      'Failed to set the shipping status.',
   );
