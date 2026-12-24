import type { PullNewOrdersInput, TrackOrdersInput } from '@wae/contract';
import { bearer, jsonResponse, mockFetch } from '@wae/test';
import { describe, expect, it } from 'vitest';
import { createAllegroAdapter } from '../../adapter';
import { AllegroError } from '../../error/allegro-error';
import { store } from '../../store/store';
import type { FakeAccount, FakeOrder } from '../../testing';
import {
   expiredToken,
   fakeAllegro,
   freshToken,
   makeUser,
   ordersPage,
   rawOrder,
   rawShipment,
   TEST_CONFIG,
   tokenResponse,
} from '../../testing';

const SINCE = '2026-12-01T00:00:00.000Z';
const TEN_MINUTES_EARLIER = '2026-11-30T23:50:00.000Z';
const day = (n: number) => `2026-12-0${n}T10:00:00.000Z`;

/** Connects alice, whose account has the given orders. */
function setUp(
   orders: Array<FakeOrder>,
   shipments: FakeAccount['shipments'] = {},
) {
   const token = freshToken('alice');
   store.getState().setUser(makeUser('alice', { accessToken: token }));

   return fakeAllegro({
      alice: { token, orders, shipments, offers: ['offer-1'] },
   });
}

const adapter = createAllegroAdapter('alice', 'alice');

const pull = (input: Partial<PullNewOrdersInput> = {}) =>
   adapter.pullNewOrders({ cursor: SINCE, ...input });

type Tracked = TrackOrdersInput['orders'][number];

const tracked = (
   externalId: string,
   { recorded = false, updatedAt = day(1) } = {},
): Tracked => ({
   externalId,
   recorded,
   sourceUpdatedAt: new Date(updatedAt),
});

const track = (...orders: Array<Tracked>) => adapter.trackOrders({ orders });

const askedDates = (api: ReturnType<typeof setUp>) =>
   api.ordersRequests().map(({ request }) => {
      const { searchParams } = new URL(request.url);

      return [
         searchParams.get('updatedAt.gte'),
         searchParams.get('updatedAt.lte'),
      ];
   });

const ids = (orders: Array<{ externalId: string }>) =>
   orders.map((order) => order.externalId);

describe('pullNewOrders(): which orders', () => {
   it('returns every order that is ready, whatever its shipping status', async () => {
      setUp([
         rawOrder('unpaid', { status: 'FILLED_IN' }),
         rawOrder('bought', { status: 'BOUGHT' }),
         rawOrder('new', { fulfillmentStatus: 'NEW' }),
         rawOrder('sent', { fulfillmentStatus: 'SENT' }),
         rawOrder('suspended', { fulfillmentStatus: 'SUSPENDED' }),
      ]);

      const { orders, recordedOrders, failures } = await pull();

      expect(ids(orders)).toEqual(['new', 'sent', 'suspended']);
      expect(recordedOrders).toEqual([]);
      expect(failures).toEqual([]);
   });

   it('returns orders cancelled by the buyer or the seller', async () => {
      setUp([
         rawOrder('by-buyer', { status: 'CANCELLED' }),
         rawOrder('by-seller', { fulfillmentStatus: 'CANCELLED' }),
      ]);

      expect((await pull()).orders).toMatchObject([
         { externalId: 'by-buyer', cancelledAt: expect.any(Date) },
         {
            externalId: 'by-seller',
            cancelledAt: null,
            fulfillmentStatus: 'CANCELLED',
         },
      ]);
   });

   it.each([
      ['no items', []],
      ['only removed items', [{ ...rawOrder('x').lineItems[0], quantity: 0 }]],
   ])('returns an order with %s as cancelled', async (_, lineItems) => {
      setUp([{ ...rawOrder('x'), lineItems }]);

      expect((await pull()).orders).toMatchObject([
         { externalId: 'x', cancelledAt: expect.any(Date) },
      ]);
   });

   it('reports orders it cannot use without blocking the others', async () => {
      setUp([
         { ...rawOrder('odd'), payment: 1 },
         {
            ...rawOrder('euro'),
            summary: { totalToPay: { amount: '100.00', currency: 'EUR' } },
         },
         rawOrder('good'),
      ]);

      const { orders, failures } = await pull();

      expect(ids(orders)).toEqual(['good']);
      expect(ids(failures)).toEqual(['odd', 'euro']);
      expect(failures[1]).toEqual({
         externalId: 'euro',
         sourceUpdatedAt: new Date(day(1)),
         cancelled: false,
         reason: 'summary.totalToPay.currency: Only PLN is supported',
         recordedOrder: null,
      });
   });

   it.each([
      ['read', { buyer: null }],
      ['checked', { delivery: null }],
   ])('says that a failed order is cancelled when it is not %s', async (_, broken) => {
      setUp([{ ...rawOrder('x', { status: 'CANCELLED' }), ...broken }]);

      expect((await pull()).failures).toMatchObject([
         { externalId: 'x', cancelled: true },
      ]);
   });

   it('returns the offers as they are on Allegro now', async () => {
      setUp([rawOrder('a'), rawOrder('b')]);

      expect((await pull()).offers).toEqual([
         {
            externalId: 'offer-1',
            title: 'Offer offer-1',
            imgSrc: 'https://a.allegroimg.com/s128b/offer-1.jpg',
         },
      ]);
   });

   it('survives an offer without an image', async () => {
      const token = freshToken('alice');
      store.getState().setUser(makeUser('alice', { accessToken: token }));
      mockFetch((request) => {
         if (request.url.includes('/sale/offers')) {
            return jsonResponse({
               offers: [{ id: 'offer-1', name: 'Mug', primaryImage: null }],
               count: 1,
               totalCount: 1,
            });
         }

         return request.url.endsWith('/shipments')
            ? jsonResponse({ shipments: [] })
            : ordersPage([rawOrder('a')]);
      });

      const { orders, offers } = await pull();

      expect(ids(orders)).toEqual(['a']);
      expect(offers).toEqual([]);
   });
});

const withParcels = (id: string, lineItemsSent: string, status = 'NEW') => ({
   ...rawOrder(id),
   fulfillment: { status, shipmentSummary: { lineItemsSent } },
});

const noAnswer = () => Promise.reject(new TypeError('fetch failed'));

describe('pullNewOrders(): parcels', () => {
   it('returns each order with its own parcels', async () => {
      setUp([rawOrder('a'), rawOrder('b')], { b: [rawShipment('parcel')] });

      expect((await pull()).orders).toMatchObject([
         { externalId: 'a', shipments: [] },
         {
            externalId: 'b',
            shipments: [
               {
                  externalId: 'parcel',
                  trackingNumbers: [{ number: 'waybill-parcel' }],
               },
            ],
         },
      ]);
   });

   it('does not ask for parcels Allegro says are not there', async () => {
      const api = setUp([
         withParcels('none', 'NONE'),
         withParcels('some', 'SOME'),
         withParcels('all', 'ALL'),
         rawOrder('unknown'),
         // The item its parcel holds may have been removed.
         withParcels('sent', 'NONE', 'SENT'),
      ]);

      await pull();

      expect(
         api
            .shipmentsRequests()
            .map(({ request }) => new URL(request.url).pathname.split('/')[3]),
      ).toEqual(['some', 'all', 'unknown', 'sent']);
   });

   it('leaves an order out while Allegro cannot give its parcels', async () => {
      setUp([rawOrder('a'), withParcels('b', 'NONE')], {
         a: new Error('Connection lost'),
      });

      const { orders, failures, leftOut } = await pull();

      expect(ids(orders)).toEqual(['b']);
      expect(failures).toEqual([]);
      expect(leftOut).toBe(
         "Orders whose parcels Allegro couldn't give: 1. " +
            'Failed to obtain shipments. Connection lost',
      );
   });

   it('stops asking for parcels once Allegro does not answer', async () => {
      const names = Array.from({ length: 12 }, (_, i) => `o${i}`);
      const api = setUp(
         names.map((name) => rawOrder(name)),
         Object.fromEntries(names.map((name) => [name, noAnswer])),
      );

      expect((await pull()).leftOut).toContain("couldn't give: 12.");
      expect(api.shipmentsRequests()).toHaveLength(5);
   });

   it('fails only the order whose parcels cannot be read', async () => {
      setUp([rawOrder('a'), rawOrder('b')], {
         a: () => jsonResponse({ errors: [{ message: 'Not found' }] }, 404),
      });

      const { orders, failures } = await pull();

      expect(ids(orders)).toEqual(['b']);
      expect(failures).toMatchObject([
         {
            externalId: 'a',
            reason: 'Failed to obtain shipments. Not found',
         },
      ]);
   });
});

const minute = (n: number) =>
   new Date(Date.parse(day(2)) + n * 60_000).toISOString();

const many = (count: number, updatedAt = minute) =>
   Array.from({ length: count }, (_, i) =>
      rawOrder(`o${i}`, { updatedAt: updatedAt(i) }),
   );

describe('pullNewOrders(): several pages', () => {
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

describe('pullNewOrders(): cursor', () => {
   it('starts at the configured date without a cursor', async () => {
      const api = setUp([]);
      const start = TEST_CONFIG.initialCursorUpdatedAtIsoDate;

      expect((await pull({ cursor: null })).nextCursor).toBe(start);
      expect(askedDates(api)).toEqual([[start, null]]);
   });

   it('starts a little before the cursor, without moving it back', async () => {
      const api = setUp([
         rawOrder('late', { updatedAt: '2026-11-30T23:55:00.000Z' }),
      ]);

      const { orders, nextCursor } = await pull();

      expect(askedDates(api)).toEqual([[TEN_MINUTES_EARLIER, null]]);
      expect(ids(orders)).toEqual(['late']);
      expect(nextCursor).toBe(SINCE);
   });

   it('moves to the newest order, whatever became of the others', async () => {
      setUp([
         { ...rawOrder('broken', { updatedAt: day(2) }), lineItems: [] },
         rawOrder('b', { updatedAt: day(5) }),
         rawOrder('c', { updatedAt: day(3), fulfillmentStatus: 'SUSPENDED' }),
      ]);

      expect((await pull()).nextCursor).toBe(day(5));
   });
});

describe('trackOrders()', () => {
   it('asks for nothing when nothing is tracked', async () => {
      const api = setUp([rawOrder('a')]);

      expect(await track()).toEqual({
         orders: [],
         recordedOrders: [],
         failures: [],
         offers: [],
         leftOut: null,
      });
      expect(api.requests).toEqual([]);
   });

   it('returns only the given orders, as they are now', async () => {
      const api = setUp([
         rawOrder('a', { sellerNote: 'new note' }),
         rawOrder('other'),
      ]);

      const { orders } = await track(tracked('a'));

      expect(orders).toMatchObject([
         { externalId: 'a', sellerNote: 'new note' },
      ]);
      expect(api.shipmentsRequests()).toHaveLength(1);
   });

   it('asks for close dates together, and skips long gaps', async () => {
      const api = setUp([]);

      await track(
         tracked('a', { updatedAt: '2026-12-01T10:00:00.000Z' }),
         tracked('b', { updatedAt: '2026-12-01T13:00:00.000Z' }),
         tracked('c', { updatedAt: '2026-12-08T10:00:00.000Z' }),
      );

      expect(askedDates(api)).toEqual([
         ['2026-12-01T10:00:00.000Z', '2026-12-01T13:00:00.000Z'],
         ['2026-12-08T10:00:00.000Z', '2026-12-08T10:00:00.000Z'],
      ]);
   });

   it('checks a recorded order only for what still counts', async () => {
      const wrongTotal = {
         summary: { totalToPay: { amount: '120.00', currency: 'PLN' } },
      };
      setUp(
         [
            { ...rawOrder('recorded'), ...wrongTotal },
            { ...rawOrder('pending'), ...wrongTotal },
         ],
         { recorded: [rawShipment('parcel')] },
      );

      const result = await track(
         tracked('recorded', { recorded: true }),
         tracked('pending'),
      );

      expect(result.orders).toEqual([]);
      expect(result.recordedOrders).toEqual([
         {
            externalId: 'recorded',
            sourceUpdatedAt: new Date(day(1)),
            cancelledAt: null,
            positions: [{ externalId: 'recorded-line-0', quantity: 1 }],
            shipments: [
               {
                  externalId: 'parcel',
                  trackingNumbers: [
                     { number: 'waybill-parcel', carrier: 'INPOST' },
                  ],
                  positions: [
                     { externalId: 'recorded-line-0', quantity: null },
                  ],
               },
            ],
            fulfillmentStatus: 'PENDING',
         },
      ]);
      expect(ids(result.failures)).toEqual(['pending']);
   });

   it('leaves an order whose date changed to the other pull', async () => {
      setUp([rawOrder('a', { status: 'CANCELLED', updatedAt: day(3) })]);

      expect((await track(tracked('a'))).orders).toEqual([]);
      expect(ids((await pull()).orders)).toEqual(['a']);
   });
});

describe('account', () => {
   it('refreshes an expired access token before pulling', async () => {
      const token = freshToken('alice');
      const { fetchMock: api } = fakeAllegro({
         alice: { token, orders: [rawOrder('a')], offers: [] },
      });
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      const answer = api.getMockImplementation()!;
      api.mockImplementation(async (input, init) =>
         new Request(input, init).url === 'https://allegro.pl/auth/oauth/token'
            ? tokenResponse(token, freshToken('alice'))
            : answer(input, init),
      );

      expect(ids((await pull()).orders)).toEqual(['a']);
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
      await expect(track(tracked('a'))).rejects.toBeInstanceOf(AllegroError);
   });
});
