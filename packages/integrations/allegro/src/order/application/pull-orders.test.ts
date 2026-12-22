import { describe, expect, it } from 'vitest';
import type { PullOrdersInput } from '@wae/contract';
import { createAllegroAdapter } from '../../adapter';
import { AllegroError } from '../../error/allegro-error';
import { store } from '../../store/store';
import type { FakeOrder } from '../../testing';
import {
   expiredToken,
   fakeAllegro,
   freshToken,
   makeUser,
   ordersPage,
   rawOrder,
   TEST_CONFIG,
   tokenResponse,
} from '../../testing';
import { bearer, jsonResponse, mockFetch } from '@wae/test';

const SINCE = '2026-12-01T00:00:00.000Z';
const day = (n: number) => `2026-12-0${n}T10:00:00.000Z`;

/** Connects alice, whose account has the given orders. */
function setUp(orders: Array<FakeOrder>) {
   const token = freshToken('alice');
   store.getState().setUser(makeUser('alice', { accessToken: token }));

   return fakeAllegro({ alice: { token, orders, offers: ['offer-1'] } });
}

const at = (iso: string) => ({ sourceUpdatedAt: new Date(iso) });

type SavedOrder = PullOrdersInput['savedOrders'][number];

const saved = (
   externalId: string,
   overrides: Partial<SavedOrder> = {},
): SavedOrder => ({
   externalId,
   status: 'PENDING',
   sourceUpdatedAt: new Date(day(1)),
   ...overrides,
});

const pull = (input: Partial<PullOrdersInput> = {}) =>
   createAllegroAdapter('alice').pullOrders({
      cursor: SINCE,
      savedOrders: [],
      ...input,
   });

const askedSince = (api: ReturnType<typeof setUp>) =>
   new URL(api.ordersRequests()[0].request.url).searchParams.get(
      'updatedAt.gte',
   );

const ids = (orders: Array<{ externalId: string }>) =>
   orders.map((order) => order.externalId);

describe('pullOrders(): which orders', () => {
   it('returns only orders that are ready', async () => {
      setUp([
         rawOrder('new', { fulfillmentStatus: 'NEW' }),
         rawOrder('processing', { fulfillmentStatus: 'PROCESSING' }),
         rawOrder('packed', { fulfillmentStatus: 'READY_FOR_SHIPMENT' }),
         rawOrder('at-point', { fulfillmentStatus: 'READY_FOR_PICKUP' }),
         rawOrder('sent', { fulfillmentStatus: 'SENT' }),
         rawOrder('picked-up', { fulfillmentStatus: 'PICKED_UP' }),
         rawOrder('suspended', { fulfillmentStatus: 'SUSPENDED' }),
         rawOrder('returned', { fulfillmentStatus: 'RETURNED' }),
      ]);

      const { orders, failures } = await pull();

      expect(ids(orders)).toEqual(['packed', 'at-point', 'sent', 'picked-up']);
      expect(failures).toEqual([]);
   });

   it('returns orders cancelled by the buyer or the seller', async () => {
      setUp([
         rawOrder('by-buyer', { status: 'CANCELLED', fulfillmentStatus: 'NEW' }),
         rawOrder('by-seller', { fulfillmentStatus: 'CANCELLED' }),
      ]);

      const { orders } = await pull();

      expect(orders).toMatchObject([
         { externalId: 'by-buyer', cancelledAt: expect.any(Date) },
         { externalId: 'by-seller', cancelledAt: expect.any(Date) },
      ]);
   });

   it('skips an order cancelled before delivery was chosen, unless it is saved', async () => {
      setUp([
         {
            ...rawOrder('abandoned', { status: 'CANCELLED' }),
            delivery: null,
         },
      ]);

      expect(await pull()).toMatchObject({ orders: [], failures: [] });

      const savedOrders = [saved('abandoned')];
      expect(ids((await pull({ savedOrders })).failures)).toEqual([
         'abandoned',
      ]);
   });

   it.each([
      ['PENDING', 'RETURNED', 'RETURNED'],
      ['PENDING', 'SUSPENDED', 'SUSPENDED'],
      ['CANCELLED', 'PROCESSING', 'PREPARING'],
   ] as const)(
      'returns a saved %s order that is now %s',
      async (status, fulfillmentStatus, expected) => {
         setUp([rawOrder('saved', { fulfillmentStatus, updatedAt: day(2) })]);

         const { orders, nextCursor } = await pull({
            savedOrders: [saved('saved', { status })],
         });

         expect(orders).toMatchObject([{ fulfillmentStatus: expected }]);
         expect(nextCursor).toBe(day(2));
      },
   );

   it.each([
      ['changed', {}],
      ['suspended', { fulfillment: { status: 'SUSPENDED' } }],
      ['broken', { lineItems: [] }],
      ['unreadable', { buyer: null }],
   ])('moves past a recorded order that is %s', async (_, overrides) => {
      setUp([{ ...rawOrder('done', { updatedAt: day(2) }), ...overrides }]);

      expect(
         await pull({ savedOrders: [saved('done', { status: 'RECORDED' })] }),
      ).toEqual({ orders: [], failures: [], offers: [], nextCursor: day(2) });
   });

   it('keeps the later copy of an order that comes twice', async () => {
      setUp([
         rawOrder('moved', { sellerNote: 'old' }),
         rawOrder('moved', { sellerNote: 'new' }),
      ]);

      const { orders } = await pull();

      expect(orders).toMatchObject([{ sellerNote: 'new' }]);
   });

   it('reports orders it cannot use without blocking the others', async () => {
      setUp([
         { ...rawOrder('odd'), status: 'READY_FOR_PROCESSING', payment: 1 },
         {
            ...rawOrder('euro'),
            summary: { totalToPay: { amount: '100.00', currency: 'EUR' } },
         },
         { ...rawOrder('extras'), surcharges: [], lineItems: [] },
         rawOrder('good'),
      ]);

      const { orders, failures } = await pull();

      expect(ids(orders)).toEqual(['good']);
      expect(ids(failures)).toEqual(['odd', 'euro', 'extras']);
      expect(failures[1].reason).toBe(
         'summary.totalToPay.currency: Only PLN is supported',
      );
   });

   it('returns the offers as they are on Allegro now', async () => {
      const { requests } = setUp([
         rawOrder('ready'),
         rawOrder('waiting', {
            fulfillmentStatus: 'NEW',
            offerIds: ['offer-2'],
         }),
      ]);

      expect((await pull()).offers).toEqual([
         {
            externalId: 'offer-1',
            title: 'Offer offer-1',
            imgSrc: 'https://a.allegroimg.com/s128b/offer-1.jpg',
         },
      ]);
      const offersUrl = requests.at(-1)!.request.url;
      expect(new URL(offersUrl).searchParams.getAll('offer.id')).toEqual([
         'offer-1',
      ]);
   });
});

const minute = (n: number) =>
   new Date(Date.parse(day(2)) + n * 60_000).toISOString();

const many = (count: number, updatedAt = minute) =>
   Array.from({ length: count }, (_, i) =>
      rawOrder(`o${i}`, { updatedAt: updatedAt(i) }),
   );

describe('pullOrders(): several pages', () => {
   it('misses no order when one changes between two pages', async () => {
      const token = freshToken('alice');
      store.getState().setUser(makeUser('alice', { accessToken: token }));
      let requests = 0;
      fakeAllegro({
         alice: {
            token,
            offers: [],
            // From the second request on, the first order is the newest one.
            get orders() {
               const [first, ...others] = many(150);
               requests += 1;
               return requests === 1
                  ? [first, ...others]
                  : [...others, { ...first, updatedAt: minute(999) }];
            },
         },
      });

      const { orders } = await pull();

      expect(new Set(ids(orders))).toEqual(
         new Set(many(150).map((order) => order.id)),
      );
      expect(orders).toHaveLength(150);
   });

   it('gets past more than a page of orders changed at the same moment', async () => {
      setUp(many(250, () => day(2)));

      expect((await pull()).orders).toHaveLength(250);
   });
});

describe('pullOrders(): situations that must not block or mislead', () => {
   it('survives an offer without an image', async () => {
      const token = freshToken('alice');
      store.getState().setUser(makeUser('alice', { accessToken: token }));
      mockFetch((request) =>
         request.url.includes('/sale/offers')
            ? jsonResponse({
                 offers: [{ id: 'offer-1', name: 'Mug', primaryImage: null }],
                 count: 1,
                 totalCount: 1,
              })
            : ordersPage([rawOrder('a')]),
      );

      const { orders, offers } = await pull();

      expect(ids(orders)).toEqual(['a']);
      expect(offers).toEqual([]);
   });

   it('leaves out an unsaved cancelled order that fails the checks', async () => {
      setUp([
         {
            ...rawOrder('extras', { status: 'CANCELLED', updatedAt: day(2) }),
            summary: { totalToPay: { amount: '120.00', currency: 'PLN' } },
         },
         rawOrder('a', { updatedAt: day(3) }),
      ]);

      expect(await pull()).toMatchObject({
         orders: [{ externalId: 'a' }],
         failures: [],
         nextCursor: day(3),
      });
   });

   it('reports a saved cancelled order that fails the checks', async () => {
      setUp([{ ...rawOrder('x', { status: 'CANCELLED' }), lineItems: [] }]);

      const { failures } = await pull({ savedOrders: [saved('x')] });

      expect(ids(failures)).toEqual(['x']);
   });
});

describe('pullOrders(): cursor', () => {
   it('starts at the cursor, or at the configured date without one', async () => {
      const first = setUp([]);
      expect((await pull()).nextCursor).toBe(SINCE);
      expect(askedSince(first)).toBe(SINCE);

      const second = setUp([]);
      await pull({ cursor: null });
      expect(askedSince(second)).toBe(
         TEST_CONFIG.initialCursorUpdatedAtIsoDate,
      );
   });

   it('starts at the oldest pending order, without moving the cursor back', async () => {
      const api = setUp([]);
      const oldestPending = '2026-11-20T00:00:00.000Z';

      const { nextCursor } = await pull({
         savedOrders: [
            saved('a', {
               status: 'RECORDED',
               ...at('2026-11-10T00:00:00.000Z'),
            }),
            saved('b', at(oldestPending)),
            saved('c', at('2026-11-25T00:00:00.000Z')),
         ],
      });

      expect(askedSince(api)).toBe(oldestPending);
      expect(nextCursor).toBe(SINCE);
   });

   it('moves to the newest order', async () => {
      setUp([
         rawOrder('a', { updatedAt: day(2) }),
         rawOrder('b', { updatedAt: day(5) }),
         rawOrder('c', { updatedAt: day(3), fulfillmentStatus: 'RETURNED' }),
      ]);

      expect((await pull()).nextCursor).toBe(day(5));
   });

   it.each([
      ['is not ready yet', { fulfillmentStatus: 'NEW' }, {}],
      ['is suspended', { fulfillmentStatus: 'SUSPENDED' }, {}],
      ['cannot be read', {}, { buyer: null }],
      ['fails the checks', {}, { lineItems: [] }],
   ] as const)(
      'stays at the oldest order that %s',
      async (_, options, broken) => {
         setUp([
            rawOrder('a', { updatedAt: day(2) }),
            { ...rawOrder('held', { updatedAt: day(3), ...options }), ...broken },
            rawOrder('b', { updatedAt: day(5) }),
         ]);

         const { orders, nextCursor } = await pull();

         expect(ids(orders)).toEqual(['a', 'b']);
         expect(nextCursor).toBe(day(3));
      },
   );
});

describe('pullOrders(): account', () => {
   it('refreshes an expired access token before pulling', async () => {
      const token = freshToken('alice');
      const { fetchMock } = setUp([rawOrder('sent')]);
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      const { fetchMock: api } = fakeAllegro({
         alice: { token, orders: [rawOrder('sent')], offers: [] },
      });
      const answer = api.getMockImplementation()!;
      api.mockImplementation(async (input, init) =>
         new Request(input, init).url === 'https://allegro.pl/auth/oauth/token'
            ? tokenResponse(token, freshToken('alice'))
            : answer(input, init),
      );

      expect(ids((await pull()).orders)).toEqual(['sent']);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(store.getState().getUserByName('alice')?.accessToken).toBe(token);
   });

   it("uses only the given account's token", async () => {
      const tokens = { alice: freshToken('alice'), bob: freshToken('bob') };
      store.getState().setUser(makeUser('alice', { accessToken: tokens.alice }));
      store.getState().setUser(makeUser('bob', { accessToken: tokens.bob }));
      const { requests } = fakeAllegro({
         alice: { token: tokens.alice, orders: [rawOrder('a')], offers: [] },
         bob: { token: tokens.bob, orders: [rawOrder('b')], offers: [] },
      });

      expect(ids((await pull()).orders)).toEqual(['a']);
      expect(new Set(requests.map(({ request }) => bearer(request)))).toEqual(
         new Set([tokens.alice]),
      );
   });

   it('rejects when Allegro refuses', async () => {
      setUp([]);
      fakeAllegro({});

      await expect(pull()).rejects.toBeInstanceOf(AllegroError);
   });
});
