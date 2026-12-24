import type { PulledOrders, TrackOrdersInput } from '@wae/contract';
import { chunkRanges, toSeconds } from '@wae/lib';
import { obtainAccessToken } from '../../auth';
import type { SellerAccount } from '../../auth/utils/seller-account';
import { store } from '../../store/store';
import { fetchOrders } from '../api';
import type { UncheckedOrder } from '../types';
import { readOrders } from './read-orders';

/** Few requests, without reading weeks nobody asked about. */
const RANGES = { minGap: toSeconds('6h') * 1000, maxRanges: 10 };

/**
 * The given orders as they are on Allegro now, found by their dates. One whose
 * date changed isn't there any more: pullNewOrders returns it instead.
 */
export async function trackOrders(
   account: SellerAccount,
   { orders: tracked }: TrackOrdersInput,
): Promise<PulledOrders> {
   if (!tracked.length) {
      return {
         orders: [],
         recordedOrders: [],
         failures: [],
         offers: [],
         leftOut: null,
      };
   }

   const { userAgent } = store.getState();
   const auth = { accessToken: await obtainAccessToken(account), userAgent };
   const trackedIds = new Set(tracked.map((order) => order.externalId));
   // By id: an order changing between two requests may be in both.
   const found = new Map<string, UncheckedOrder>();

   for (const { from, to } of chunkRanges(
      tracked.map((order) => order.sourceUpdatedAt),
      RANGES,
   )) {
      const orders = await fetchOrders(auth, {
         statuses: ['READY_FOR_PROCESSING', 'CANCELLED'],
         updatedSince: from,
         updatedUntil: to,
      });

      for (const order of orders) {
         if (trackedIds.has(order.id)) {
            found.set(order.id, order);
         }
      }
   }

   const recordedIds = new Set(
      tracked.filter((order) => order.recorded).map((o) => o.externalId),
   );

   return readOrders(account, auth, [...found.values()], recordedIds);
}
