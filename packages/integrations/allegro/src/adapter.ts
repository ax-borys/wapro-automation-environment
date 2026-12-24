import type { SalesChannelAdapter } from '@wae/contract';
import { pullNewOrders, pushFulfillment, trackOrders } from './order';
import type { User } from './store/store';

/**
 * The adapter for one connected Allegro account and its seller. It fails once
 * the account is another seller's: their orders belong to another channel.
 */
export const createAllegroAdapter = (
   name: User['name'],
   allegroLogin: string,
): SalesChannelAdapter => {
   const account = { name, allegroLogin };

   return {
      pullNewOrders: (input) => pullNewOrders(account, input),
      trackOrders: (input) => trackOrders(account, input),
      pushFulfillment: (input) => pushFulfillment(account, input),
   };
};
