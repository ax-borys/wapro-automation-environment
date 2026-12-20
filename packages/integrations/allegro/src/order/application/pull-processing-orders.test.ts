import { describe, expect, it } from 'vitest';
import { pullProcessingOrdersSince } from './pull-processing-orders';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import type { RawOrder } from '../types';
import { bearer, jsonResponse, mockFetch } from '@wae/test';
import {
   expiredToken,
   freshToken,
   makeUser,
   offersPage,
   ordersPage,
   rawOrder,
   tokenResponse,
} from '../../testing';

const SINCE = new Date('2026-12-01T00:00:00.000Z');
const cursorAt = (iso: string) => ({ lastSyncUpdatedAt: new Date(iso) });

type Account = {
   token: string;
   orders: Array<RawOrder>;
   offers: Array<string>;
};

/**
 * Fakes the Allegro REST API for several seller accounts. The access token decides which
 * account a request belongs to, just like on the real API.
 */
function fakeAllegro(accounts: Record<string, Account>) {
   const ownerOf = (request: Request) =>
      Object.keys(accounts).find(
         (name) => accounts[name].token === bearer(request),
      );

   return mockFetch((request) => {
      const url = new URL(request.url);
      const owner = ownerOf(request);

      if (!owner) {
         return jsonResponse({ errors: [{ code: 'NotAuthorized' }] }, 401);
      }

      const account = accounts[owner];

      if (url.pathname === '/order/checkout-forms') {
         const gte = url.searchParams.get('updatedAt.gte');
         const orders = account.orders.filter(
            (o) => !gte || o.updatedAt >= gte,
         );
         return ordersPage(orders);
      }

      if (url.pathname === '/sale/offers') {
         const ids = url.searchParams.getAll('offer.id');
         return offersPage(
            account.offers.filter((id) => !ids.length || ids.includes(id)),
         );
      }

      return jsonResponse({ errors: [] }, 404);
   });
}

function seed(...names: Array<string>) {
   const tokens: Record<string, string> = {};
   for (const name of names) {
      tokens[name] = freshToken(name);
      store.getState().setUser(makeUser(name, { accessToken: tokens[name] }));
   }
   return tokens;
}

const ids = (result: { orders: Array<{ externalId: string }> }) =>
   result.orders.map((o) => o.externalId);

describe('pullProcessingOrdersSince: one user', () => {
   it('returns only orders that moved to PROCESSING, mapped with their offer data', async () => {
      const { alice } = seed('alice');
      fakeAllegro({
         alice: {
            token: alice,
            offers: ['offer-1'],
            orders: [
               rawOrder('shipped', {
                  fulfillmentStatus: 'READY_FOR_SHIPMENT',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
               rawOrder('sent', {
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-03T10:00:00.000Z',
               }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(ids(result.alice)).toEqual(['shipped', 'sent']);
      expect(result.alice.orders[0]).toMatchObject({
         status: 'PROCESSING',
         src: 'allegro',
         positions: [
            {
               title: 'Offer offer-1',
               offer: { externalId: 'offer-1', src: 'allegro' },
            },
         ],
      });
   });

   it('returns an order once, as it came last, when Allegro sends it twice', async () => {
      const { alice } = seed('alice');
      fakeAllegro({
         alice: {
            token: alice,
            offers: ['offer-1'],
            orders: [
               rawOrder('moved', { sellerNote: 'old' }),
               rawOrder('other'),
               rawOrder('moved', { sellerNote: 'new' }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(ids(result.alice)).toEqual(['moved', 'other']);
      expect(result.alice.orders[0].sellerNote).toBe('new');
   });

   it('queries orders updated since the cursor', async () => {
      const { alice } = seed('alice');
      const { requests } = fakeAllegro({
         alice: { token: alice, offers: [], orders: [] },
      });

      await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      const ordersRequest = requests.find(({ request }) =>
         request.url.includes('checkout-forms'),
      )!;
      const params = new URL(ordersRequest.request.url).searchParams;
      expect(params.get('updatedAt.gte')).toBe(SINCE.toISOString());
      expect(params.get('status')).toBe('READY_FOR_PROCESSING');
      expect(params.get('sort')).toBe('updatedAt');
   });

   it('keeps the same cursor when there are no orders', async () => {
      const { alice } = seed('alice');
      fakeAllegro({ alice: { token: alice, offers: [], orders: [] } });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(result.alice).toEqual({
         orders: [],
         cursor: { lastSyncUpdatedAt: SINCE },
      });
   });

   it('moves the cursor to the newest order when every order is PROCESSING', async () => {
      const { alice } = seed('alice');
      fakeAllegro({
         alice: {
            token: alice,
            offers: ['offer-1'],
            orders: [
               rawOrder('o1', {
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
               rawOrder('o2', {
                  fulfillmentStatus: 'PICKED_UP',
                  updatedAt: '2026-12-05T10:00:00.000Z',
               }),
               rawOrder('o3', {
                  fulfillmentStatus: 'READY_FOR_PICKUP',
                  updatedAt: '2026-12-03T10:00:00.000Z',
               }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(result.alice.cursor).toEqual(cursorAt('2026-12-05T10:00:00.000Z'));
   });

   // An order still waiting (NEW or PROCESSING on Allegro) must be seen again on the next pull,
   // so the cursor cannot move past the oldest of them.
   it('holds the cursor at the oldest order that is not PROCESSING yet', async () => {
      const { alice } = seed('alice');
      fakeAllegro({
         alice: {
            token: alice,
            offers: ['offer-1'],
            orders: [
               rawOrder('sent', {
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
               rawOrder('waiting-old', {
                  fulfillmentStatus: 'NEW',
                  updatedAt: '2026-12-03T10:00:00.000Z',
               }),
               rawOrder('waiting-new', {
                  fulfillmentStatus: 'PROCESSING',
                  updatedAt: '2026-12-04T10:00:00.000Z',
               }),
               rawOrder('sent-later', {
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-06T10:00:00.000Z',
               }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(ids(result.alice)).toEqual(['sent', 'sent-later']);
      expect(result.alice.cursor).toEqual(cursorAt('2026-12-03T10:00:00.000Z'));
   });

   it('skips cancelled orders and does not let them hold the cursor', async () => {
      const { alice } = seed('alice');
      fakeAllegro({
         alice: {
            token: alice,
            offers: ['offer-1'],
            orders: [
               rawOrder('cancelled', {
                  fulfillmentStatus: 'CANCELLED',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
               rawOrder('sent', {
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-04T10:00:00.000Z',
               }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(ids(result.alice)).toEqual(['sent']);
      expect(result.alice.cursor).toEqual(cursorAt('2026-12-04T10:00:00.000Z'));
   });

   it('refreshes an expired access token before pulling', async () => {
      const newAccess = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      const api = fakeAllegro({
         alice: {
            token: newAccess,
            offers: ['offer-1'],
            orders: [rawOrder('sent', { fulfillmentStatus: 'SENT' })],
         },
      });
      const allegroApi = api.fetchMock.getMockImplementation()!;
      api.fetchMock.mockImplementation(async (input, init) => {
         const request = new Request(input, init);
         return request.url === 'https://allegro.pl/auth/oauth/token'
            ? tokenResponse(newAccess, freshToken('alice'))
            : allegroApi(input, init);
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(ids(result.alice)).toEqual(['sent']);
      expect(store.getState().getUserByName('alice')?.accessToken).toBe(
         newAccess,
      );
   });
});

describe('pullProcessingOrdersSince: several users', () => {
   it("pulls each user's orders with their own token and cursor, keyed by user name", async () => {
      const tokens = seed('alice', 'bob');
      const { requests } = fakeAllegro({
         alice: {
            token: tokens.alice,
            offers: ['offer-a'],
            orders: [
               rawOrder('alice-1', {
                  offerIds: ['offer-a'],
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
            ],
         },
         bob: {
            token: tokens.bob,
            offers: ['offer-b'],
            orders: [
               rawOrder('bob-1', {
                  offerIds: ['offer-b'],
                  fulfillmentStatus: 'SENT',
                  updatedAt: '2026-12-07T10:00:00.000Z',
               }),
            ],
         },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'alice', cursor: cursorAt('2026-12-01T00:00:00.000Z') },
         { name: 'bob', cursor: cursorAt('2026-12-06T00:00:00.000Z') },
      ]);

      expect(Object.keys(result).sort()).toEqual(['alice', 'bob']);
      expect(ids(result.alice)).toEqual(['alice-1']);
      expect(ids(result.bob)).toEqual(['bob-1']);
      expect(result.alice.cursor).toEqual(cursorAt('2026-12-02T10:00:00.000Z'));
      expect(result.bob.cursor).toEqual(cursorAt('2026-12-07T10:00:00.000Z'));

      const orderRequests = requests.filter(({ request }) =>
         request.url.includes('checkout-forms'),
      );
      expect(
         orderRequests.map(({ request }) => [
            bearer(request),
            new URL(request.url).searchParams.get('updatedAt.gte'),
         ]),
      ).toEqual([
         [tokens.alice, '2026-12-01T00:00:00.000Z'],
         [tokens.bob, '2026-12-06T00:00:00.000Z'],
      ]);
   });

   it('only pulls the users that were asked for', async () => {
      const tokens = seed('alice', 'bob');
      const { requests } = fakeAllegro({
         alice: { token: tokens.alice, offers: [], orders: [] },
         bob: { token: tokens.bob, offers: [], orders: [] },
      });

      const result = await pullProcessingOrdersSince([
         { name: 'bob', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(Object.keys(result)).toEqual(['bob']);
      const orderTokens = requests
         .filter(({ request }) => request.url.includes('checkout-forms'))
         .map(({ request }) => bearer(request));
      expect(orderTokens).toEqual([tokens.bob]);
   });

   it('looks up offers only in the account that owns the orders', async () => {
      const tokens = seed('alice', 'bob');
      const { requests } = fakeAllegro({
         alice: {
            token: tokens.alice,
            offers: ['offer-a'],
            orders: [
               rawOrder('alice-1', {
                  offerIds: ['offer-a'],
                  fulfillmentStatus: 'SENT',
               }),
            ],
         },
         bob: { token: tokens.bob, offers: ['offer-b'], orders: [] },
      });

      await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
         { name: 'bob', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      const offerRequests = requests.filter(({ request }) =>
         request.url.includes('/sale/offers'),
      );
      expect(offerRequests.map(({ request }) => bearer(request))).toEqual([
         tokens.alice,
      ]);
      expect(
         new URL(offerRequests[0].request.url).searchParams.getAll('offer.id'),
      ).toEqual(['offer-a']);
   });

   it('does not look up offers when there are no orders', async () => {
      const tokens = seed('alice');
      const { requests } = fakeAllegro({
         alice: { token: tokens.alice, offers: ['offer-a'], orders: [] },
      });

      await pullProcessingOrdersSince([
         { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
      ]);

      expect(
         requests.filter(({ request }) => request.url.includes('/sale/offers')),
      ).toEqual([]);
   });

   it('returns an empty result without calling Allegro when no users are given', async () => {
      const { fetchMock } = mockFetch(() => ordersPage([]));

      await expect(pullProcessingOrdersSince([])).resolves.toEqual({});
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('rejects with INVALID_REFERENCE when a user does not exist', async () => {
      const tokens = seed('alice');
      fakeAllegro({ alice: { token: tokens.alice, offers: [], orders: [] } });

      await expect(
         pullProcessingOrdersSince([
            { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
            { name: 'ghost', cursor: { lastSyncUpdatedAt: SINCE } },
         ]),
      ).rejects.toSatisfy(
         (error: AllegroError) => error.code === 'INVALID_REFERENCE',
      );
   });

   it("rejects when one user's orders request fails", async () => {
      const tokens = seed('alice', 'bob');
      fakeAllegro({
         alice: { token: tokens.alice, offers: [], orders: [] },
         // bob's token is not known to the fake API, so Allegro answers 401
      });

      await expect(
         pullProcessingOrdersSince([
            { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
            { name: 'bob', cursor: { lastSyncUpdatedAt: SINCE } },
         ]),
      ).rejects.toBeInstanceOf(AllegroError);
      void tokens;
   });

   it('rejects when an order refers to an offer no account returns', async () => {
      const tokens = seed('alice');
      fakeAllegro({
         alice: {
            token: tokens.alice,
            offers: [],
            orders: [
               rawOrder('o1', {
                  offerIds: ['missing-offer'],
                  fulfillmentStatus: 'SENT',
               }),
            ],
         },
      });

      await expect(
         pullProcessingOrdersSince([
            { name: 'alice', cursor: { lastSyncUpdatedAt: SINCE } },
         ]),
      ).rejects.toThrow(/Failed to match offer/);
   });
});
