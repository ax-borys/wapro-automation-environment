import { AllegroError } from '../error';
import type { FetchOrdersOptions } from '../order/api/fetch-orders';
import type { AuthOptions } from '../order/api/headers';
import type { RawOrder, RawShipment, UncheckedOrder } from '../order/types';
import type { QueryParams } from '../offer/api/fetch-offers';
import type { MockOrder } from './orders';
import { buildOrders, MOCK_OFFERS } from './orders';

/**
 * The fake Allegro of ALLEGRO_MOCKING_SERVICE_MODE. Kept in memory: restarting
 * the API brings the first orders back.
 */
export const mockOrders = new Map<RawOrder['id'], MockOrder>(
   buildOrders(new Date()).map((mock) => [mock.order.id, mock]),
);

const lineItemsSent = ({ order, shipments }: MockOrder) => {
   const sent = new Set(
      shipments.flatMap((s) => s.lineItems.map(({ id }) => id)),
   );
   const count = order.lineItems.filter(({ id }) => sent.has(id)).length;

   if (count === 0) {
      return 'NONE';
   }

   return count === order.lineItems.length ? 'ALL' : 'SOME';
};

export function fetchOrders(
   _auth: AuthOptions,
   { statuses, updatedSince, updatedUntil }: FetchOrdersOptions,
): Promise<Array<UncheckedOrder>> {
   const found = [...mockOrders.values()].filter(({ order }) => {
      const updatedAt = new Date(order.updatedAt);

      return (
         statuses.includes(order.status) &&
         updatedAt >= updatedSince &&
         (!updatedUntil || updatedAt <= updatedUntil)
      );
   });

   return Promise.resolve(
      found
         .map((mock) => ({
            ...mock.order,
            fulfillment: {
               ...mock.order.fulfillment,
               shipmentSummary: { lineItemsSent: lineItemsSent(mock) },
            },
         }))
         .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
   );
}

export const fetchShipments = (
   _auth: AuthOptions,
   orderId: string,
): Promise<Array<RawShipment>> =>
   Promise.resolve(mockOrders.get(orderId)?.shipments ?? []);

/** Unknown e.g. when the order was added before the API was restarted. */
function mockOrder(orderId: string): RawOrder {
   const mock = mockOrders.get(orderId);

   if (!mock) {
      throw new AllegroError(
         'UNAVAILABLE',
         'There is no such mock order.',
         new AllegroError('NOT_FOUND', 'No such order.', undefined, {
            originalStatus: 404,
         }),
      );
   }

   return mock.order;
}

// Async, so that an unknown order rejects like a real request.
export async function fetchFulfillmentStatus(
   _auth: AuthOptions,
   orderId: string,
): Promise<RawOrder['fulfillment']['status']> {
   return mockOrder(orderId).fulfillment.status;
}

export async function setFulfillment(
   _auth: AuthOptions,
   orderId: string,
   status: RawOrder['fulfillment']['status'],
): Promise<void> {
   mockOrder(orderId).fulfillment.status = status;
}

export function fetchOffers(_accessToken: string, queryParams?: QueryParams) {
   const ids = queryParams?.['offer.id'];
   const offers = MOCK_OFFERS.filter(({ id }) => !ids || ids.includes(id));

   return Promise.resolve({
      offers,
      count: offers.length,
      totalCount: offers.length,
   });
}
