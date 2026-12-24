import type { PulledNewOrders, PullNewOrdersInput } from '@wae/contract';
import { toSeconds } from '@wae/lib';
import { obtainAccessToken } from '../../auth';
import type { SellerAccount } from '../../auth/utils/seller-account';
import { store } from '../../store/store';
import { fetchOrders } from '../api';
import { readOrders } from './read-orders';

/**
 * Each pull starts this long before the cursor. Allegro doesn't promise that
 * changes show up in the order of their dates, and a late one behind the
 * cursor would be lost for good. Saving an order twice is harmless.
 */
const OVERLAP_MS = toSeconds('10m') * 1000;

/**
 * One account's orders that became ready, or were cancelled, since the cursor.
 * An order that isn't ready yet gets a new date once it is.
 */
export async function pullNewOrders(
   account: SellerAccount,
   { cursor }: PullNewOrdersInput,
): Promise<PulledNewOrders> {
   const { userAgent, initialCursorUpdatedAtIsoDate } = store.getState();
   const auth = { accessToken: await obtainAccessToken(account), userAgent };
   const pulledUntil = new Date(cursor ?? initialCursorUpdatedAtIsoDate);

   const orders = await fetchOrders(auth, {
      statuses: ['READY_FOR_PROCESSING', 'CANCELLED'],
      updatedSince: cursor
         ? new Date(pulledUntil.getTime() - OVERLAP_MS)
         : pulledUntil,
   });
   const newest = Math.max(
      pulledUntil.getTime(),
      ...orders.map((order) => new Date(order.updatedAt).getTime()),
   );

   return {
      ...(await readOrders(account, auth, orders)),
      nextCursor: new Date(newest).toISOString(),
   };
}
