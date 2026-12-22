import type { SalesChannelAdapter } from '@wae/contract';
import { pullNewOrders, trackOrders } from './order';
import type { User } from './store/store';

/** The adapter for one connected Allegro account. */
export const createAllegroAdapter = (
   userName: User['name'],
): SalesChannelAdapter => ({
   pullNewOrders: (input) => pullNewOrders(userName, input),
   trackOrders: (input) => trackOrders(userName, input),
   // Doesn't tell Allegro anything yet. null = nothing new: WAE keeps the
   // status it last saw there.
   pushFulfillment: () => Promise.resolve({ status: null }),
});
