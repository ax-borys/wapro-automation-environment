import type { SalesChannelAdapter } from '@wae/contract';
import { pullOrders } from './order';
import type { User } from './store/store';

/** The adapter for one connected Allegro account. */
export const createAllegroAdapter = (
   userName: User['name'],
): SalesChannelAdapter => ({
   pullOrders: (input) => pullOrders(userName, input),
});
