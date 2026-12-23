import type { SalesChannelAdapter } from '@wae/contract';
import { pullNewOrders, pushFulfillment, trackOrders } from './order';
import type { User } from './store/store';

/** The adapter for one connected Allegro account. */
export const createAllegroAdapter = (
   userName: User['name'],
): SalesChannelAdapter => ({
   pullNewOrders: (input) => pullNewOrders(userName, input),
   trackOrders: (input) => trackOrders(userName, input),
   pushFulfillment: (input) => pushFulfillment(userName, input),
});
