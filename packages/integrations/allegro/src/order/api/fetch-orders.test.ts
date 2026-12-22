import { describe, expect, it } from 'vitest';
import type { FetchOrdersOptions } from './fetch-orders';
import { fetchOrders } from './fetch-orders';
import { AllegroError } from '../../error/allegro-error';
import { jsonResponse, mockFetch } from '@wae/test';
import { ordersPage, rawOrder } from '../../testing';

const auth = { accessToken: 'token-a', userAgent: 'wae-test/1.0' };
const at = (minute: number) =>
   new Date(Date.UTC(2026, 11, 2, 10, minute)).toISOString();

const options = {
   statuses: ['READY_FOR_PROCESSING', 'CANCELLED'],
   updatedSince: new Date('2026-12-01T00:00:00.000Z'),
} satisfies FetchOrdersOptions;

/** Orders changed one minute after another. */
const orders = (count: number, from = 0) =>
   Array.from({ length: count }, (_, i) =>
      rawOrder(`order-${from + i}`, { updatedAt: at(from + i) }),
   );

describe('fetchOrders', () => {
   it('sends the auth headers and filters to Allegro', async () => {
      const { requests } = mockFetch(() => ordersPage([]));

      await expect(fetchOrders(auth, options)).resolves.toEqual([]);

      expect(requests).toHaveLength(1);
      const { request } = requests[0];
      const url = new URL(request.url);
      expect(url.origin + url.pathname).toBe(
         'https://api.allegro.pl/order/checkout-forms',
      );
      expect([...url.searchParams]).toEqual([
         ['sort', 'updatedAt'],
         ['updatedAt.gte', '2026-12-01T00:00:00.000Z'],
         ['limit', '100'],
         ['offset', '0'],
         ['status', 'READY_FOR_PROCESSING'],
         ['status', 'CANCELLED'],
      ]);
      expect(request.headers.get('Authorization')).toBe('Bearer token-a');
      expect(request.headers.get('Accept')).toBe(
         'application/vnd.allegro.public.v1+json',
      );
      expect(request.headers.get('User-Agent')).toBe('wae-test/1.0');
   });

   it('ends at the given date', async () => {
      const { requests } = mockFetch(() => ordersPage([]));

      await fetchOrders(auth, { ...options, updatedUntil: new Date(at(5)) });

      const { searchParams } = new URL(requests[0].request.url);
      expect(searchParams.get('updatedAt.lte')).toBe(at(5));
   });

   it('starts each page at the date the last one ended with', async () => {
      const pages = [orders(2, 0), orders(2, 1), orders(1, 2)];
      const { requests } = mockFetch(() => ordersPage(pages.shift()!));

      const result = await fetchOrders(auth, { ...options, pageSize: 2 });

      expect(result.map((o) => o.id)).toEqual(['order-0', 'order-1', 'order-2']);
      expect(
         requests.map(({ request }) => {
            const { searchParams } = new URL(request.url);
            return [searchParams.get('updatedAt.gte'), searchParams.get('offset')];
         }),
      ).toEqual([
         ['2026-12-01T00:00:00.000Z', '0'],
         [at(1), '0'],
         [at(2), '0'],
      ]);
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

      await expect(fetchOrders(auth, { ...options, pageSize: 2 })).rejects.toSatisfy(
         (error: AllegroError) =>
            error instanceof AllegroError &&
            error.message === 'Failed to obtain orders.' &&
            error.cause instanceof AllegroError &&
            error.cause.details?.originalStatus === 401,
      );
   });

   it('rejects when an order has no id or date to go by', async () => {
      mockFetch(() =>
         ordersPage([{ ...rawOrder('o1'), updatedAt: undefined }]),
      );

      await expect(fetchOrders(auth, options)).rejects.toBeInstanceOf(AllegroError);
   });
});
