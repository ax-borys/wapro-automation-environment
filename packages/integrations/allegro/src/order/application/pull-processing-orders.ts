import { obtainAccessToken } from '../../auth';
import type { SyncCursor } from '../../core';
import { createCursor } from '../../core';
import { errorOccured } from '../../error';
import { getOffersById } from '../../offer';
import type { User } from '../../store/store';
import { store } from '../../store/store';
import { fetchOrders } from '../api';
import { mapOrder } from '../mappers/map-order';
import type { Order } from '../mappers/map-order';

type PullOrdersResult = { orders: Array<Order>; cursor: SyncCursor };

function pickLowestDate(dates: Array<Date>): Date {
   if (!dates.length) {
      throw errorOccured(
         'UNPROCESSABLE',
         'pickLowestDate argument must be not empty array.',
      );
   }

   const lowestTimestamp = Math.min(...dates.map((date) => date.getTime()));

   const lowestDate = new Date(lowestTimestamp);

   return lowestDate;
}

function pickHighestDate(dates: Array<Date>): Date {
   if (!dates.length) {
      throw errorOccured(
         'UNPROCESSABLE',
         'pickHighestDate argument must be not empty array.',
      );
   }

   const highestTimestamp = Math.max(...dates.map((date) => date.getTime()));

   const highestDate = new Date(highestTimestamp);

   return highestDate;
}

async function pullUserProcessingOrdersSince(
   userName: User['name'],
   cursor: SyncCursor,
): Promise<PullOrdersResult> {
   const { userAgent } = store.getState();
   const accessToken = await obtainAccessToken(userName);

   const { checkoutForms: rawOrders } = await fetchOrders(
      { accessToken, userAgent },
      {
         sort: 'updatedAt',
         status: 'READY_FOR_PROCESSING',
         updatedAtGte: cursor.lastSyncUpdatedAt,
         pageSize: 100,
      },
   );

   // An order that changes while its pages are being fetched moves to a later
   // page and comes twice: keep the later one.
   const uniqueRawOrders = [
      ...new Map(rawOrders.map((order) => [order.id, order])).values(),
   ];

   // handle possibility that order might be cancelled manually
   const filteredRawOrders = uniqueRawOrders.filter(
      (rawOrder) => rawOrder.fulfillment.status !== 'CANCELLED',
   );

   const involvedOffers = await getOffersById(
      userName,
      filteredRawOrders.flatMap((rawOrder) =>
         rawOrder.lineItems.map((i) => i.offer.id),
      ),
   );

   const orders = filteredRawOrders.map((i) => mapOrder(i, involvedOffers));
   const processingOrders = orders.filter(
      (order): order is typeof order & { status: 'PROCESSING' } =>
         order.status === 'PROCESSING',
   );

   const notProcessingOrders = orders.filter(
      (
         order,
      ): order is typeof order & {
         status: Exclude<(typeof order)['status'], 'PROCESSING'>;
      } => order.status !== 'PROCESSING',
   );

   const newCursor: SyncCursor = notProcessingOrders.length
      ? createCursor(
           pickLowestDate(notProcessingOrders.map((order) => order.preparedAt)),
        )
      : processingOrders.length
        ? createCursor(
             pickHighestDate(processingOrders.map((order) => order.preparedAt)),
          )
        : { ...cursor };

   return {
      orders: processingOrders,
      cursor: newCursor,
   };
}

/**
 * Pulls orders that moved to PROCESSING for each given account, all accounts at once.
 * Rejects if any account fails, so no cursor gets saved for a partial result.
 */
export async function pullProcessingOrdersSince(
   usersInfo: Array<{
      name: User['name'];
      cursor: SyncCursor;
   }>,
): Promise<Record<User['name'], PullOrdersResult>> {
   const results = await Promise.all(
      usersInfo.map((userInfo) =>
         pullUserProcessingOrdersSince(userInfo.name, userInfo.cursor),
      ),
   );

   return Object.fromEntries(
      usersInfo.map((userInfo, i) => [userInfo.name, results[i]]),
   );
}
