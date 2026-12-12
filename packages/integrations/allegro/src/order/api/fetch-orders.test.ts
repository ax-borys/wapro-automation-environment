import { describe, expect, it } from 'vitest';
import { fetchOrders } from './fetch-orders';
import { AllegroError } from '../../error/allegro-error';
import { jsonResponse, mockFetch } from '@wae/test';
import { ordersPage, rawOrder } from '../../testing';

const auth = { accessToken: 'token-a', userAgent: 'wae-test/1.0' };
const orders = (count: number, from = 0) =>
   Array.from({ length: count }, (_, i) => rawOrder(`order-${from + i}`));

describe('fetchOrders', () => {
   it('sends the auth headers and filters to Allegro', async () => {
      const { requests } = mockFetch(() => ordersPage([]));

      await fetchOrders(auth, {
         sort: 'updatedAt',
         status: 'READY_FOR_PROCESSING',
         fulfillmentStatus: 'NEW',
         updatedAtGte: new Date('2026-12-01T00:00:00.000Z'),
         updatedAtLte: new Date('2026-12-02T00:00:00.000Z'),
         pageSize: 50,
      });

      const { request } = requests[0];
      const url = new URL(request.url);
      expect(url.origin + url.pathname).toBe(
         'https://api.allegro.pl/order/checkout-forms',
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
         limit: '50',
         offset: '0',
         sort: 'updatedAt',
         status: 'READY_FOR_PROCESSING',
         'fulfillment.status': 'NEW',
         'updatedAt.gte': '2026-12-01T00:00:00.000Z',
         'updatedAt.lte': '2026-12-02T00:00:00.000Z',
      });
      expect(request.headers.get('Authorization')).toBe('Bearer token-a');
      expect(request.headers.get('Accept')).toBe(
         'application/vnd.allegro.public.v1+json',
      );
      expect(request.headers.get('User-Agent')).toBe('wae-test/1.0');
   });

   it('leaves out filters that were not given', async () => {
      const { requests } = mockFetch(() => ordersPage([]));

      await fetchOrders(auth);

      expect(
         Object.fromEntries(new URL(requests[0].request.url).searchParams),
      ).toEqual({
         limit: '100',
         offset: '0',
      });
   });

   it('returns an empty list when there are no orders', async () => {
      const { fetchMock } = mockFetch(() => ordersPage([]));

      await expect(fetchOrders(auth)).resolves.toEqual({
         checkoutForms: [],
         count: 0,
         totalCount: 0,
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   it('follows pages by offset until a page is not full', async () => {
      const pages = [orders(2, 0), orders(2, 2), orders(1, 4)];
      const { requests } = mockFetch(() => ordersPage(pages.shift()!, 5));

      const result = await fetchOrders(auth, { pageSize: 2 });

      expect(result.checkoutForms.map((o) => o.id)).toEqual([
         'order-0',
         'order-1',
         'order-2',
         'order-3',
         'order-4',
      ]);
      expect(result).toMatchObject({ count: 5, totalCount: 5 });
      expect(
         requests.map(({ request }) =>
            new URL(request.url).searchParams.get('offset'),
         ),
      ).toEqual(['0', '2', '4']);
   });

   it('stops when totalCount is reached even if the last page is full', async () => {
      const pages = [orders(2, 0), orders(2, 2)];
      const { fetchMock } = mockFetch(() => ordersPage(pages.shift()!, 4));

      const result = await fetchOrders(auth, { pageSize: 2 });

      expect(result.count).toBe(4);
      expect(fetchMock).toHaveBeenCalledTimes(2);
   });

   it('stops at pagesLimit', async () => {
      let offset = 0;
      const { fetchMock } = mockFetch(() => {
         const page = orders(2, offset);
         offset += 2;
         return ordersPage(page, 100);
      });

      const result = await fetchOrders(auth, { pageSize: 2, pagesLimit: 2 });

      expect(result.count).toBe(4);
      expect(result.totalCount).toBe(100);
      expect(fetchMock).toHaveBeenCalledTimes(2);
   });

   it('rejects when a page fails partway through', async () => {
      let call = 0;
      mockFetch(() =>
         call++ === 0
            ? ordersPage(orders(2), 4)
            : jsonResponse(
                 { errors: [{ code: 'NotAuthorizedException' }] },
                 401,
              ),
      );

      await expect(fetchOrders(auth, { pageSize: 2 })).rejects.toSatisfy(
         (error: AllegroError) =>
            error instanceof AllegroError &&
            error.message === 'Failed to obtain orders.' &&
            error.cause instanceof AllegroError &&
            error.cause.details?.originalStatus === 401,
      );
   });

   it('rejects when an order does not match the schema', async () => {
      mockFetch(() =>
         ordersPage([
            // Deliberately invalid: the schema must reject this status.
            // oxlint-disable-next-line typescript/no-unsafe-type-assertion
            { ...rawOrder('o1'), status: 'UNKNOWN_STATUS' } as never,
         ]),
      );

      await expect(fetchOrders(auth)).rejects.toBeInstanceOf(AllegroError);
   });
});
