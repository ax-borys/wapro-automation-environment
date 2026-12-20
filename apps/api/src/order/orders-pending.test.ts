import { describe, expect, it } from 'vitest';
import { parseErrorBody } from '../test/error-body';
import { testClient } from 'hono/testing';
import { fetchCursor, saveCursor } from '@wae/allegro';
import { customersTable, db, offersTable, ordersTable } from '@wae/db';
import { app } from '../app';
import { allegroJwt, fakeAllegro, rawOrder } from '@wae/allegro/testing';
import { eq } from 'drizzle-orm';
import { jsonResponse } from '@wae/test';
import { addAllegroUser, storedUser } from '../test/allegro';
import { TEST_CONFIG } from '@wae/allegro/testing';

const client = testClient(app);

const pullPending = () => client.order.orders.pending.$get();

async function pendingOrders() {
   const response = await pullPending();
   const body = await response.json();

   expect(response.status).toBe(200);
   expect(body.error).toBeNull();

   return body.data;
}

const cursorOf = (name: string) =>
   fetchCursor(name, 'processingOrders').lastSyncUpdatedAt.toISOString();

describe('GET /order/orders/pending', () => {
   it('returns no orders and does not call Allegro when there are no accounts', async () => {
      const { fetchMock } = fakeAllegro({});

      await expect(pendingOrders()).resolves.toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('saves orders from one account and returns them with their offers', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [rawOrder('order-1', { offerIds: ['offer-1'] })],
         },
      });

      const orders = await pendingOrders();

      expect(orders).toHaveLength(1);
      expect(orders[0]).toMatchObject({
         externalId: 'order-1',
         src: 'allegro',
         status: 'PROCESSING',
         customer: { externalId: 'login-order-1' },
         positions: [
            {
               quantity: 1,
               offer: {
                  externalId: 'offer-1',
                  title: 'Offer offer-1',
                  imgSrc: 'https://a.allegroimg.com/s128b/offer-1.jpg',
               },
            },
         ],
      });

      const offers = await db.select().from(offersTable);
      expect(offers.map((offer) => offer.externalId)).toEqual(['offer-1']);
   });

   it('pulls every account with its own token and cursor and returns all their orders', async () => {
      const alice = addAllegroUser('alice', {
         cursors: {
            readyForProcessingOrders: {
               lastSyncUpdatedAt: TEST_CONFIG.initialCursorUpdatedAtIsoDate,
            },
            processingOrders: { lastSyncUpdatedAt: '2026-12-01T00:00:00.000Z' },
         },
      });
      const bob = addAllegroUser('bob', {
         cursors: {
            readyForProcessingOrders: {
               lastSyncUpdatedAt: TEST_CONFIG.initialCursorUpdatedAtIsoDate,
            },
            processingOrders: { lastSyncUpdatedAt: '2026-12-05T00:00:00.000Z' },
         },
      });
      const { ordersRequests } = fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-a'],
            orders: [
               rawOrder('alice-1', {
                  offerIds: ['offer-a'],
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
            ],
         },
         bob: {
            token: bob.accessToken!,
            offers: ['offer-b'],
            orders: [
               rawOrder('bob-1', {
                  offerIds: ['offer-b'],
                  updatedAt: '2026-12-06T10:00:00.000Z',
               }),
            ],
         },
      });

      const orders = await pendingOrders();

      expect(orders.map((order) => order.externalId).sort()).toEqual([
         'alice-1',
         'bob-1',
      ]);

      const sent = ordersRequests().map(({ request }) => ({
         token: request.headers.get('Authorization'),
         since: new URL(request.url).searchParams.get('updatedAt.gte'),
      }));
      expect(sent).toContainEqual({
         token: `Bearer ${alice.accessToken}`,
         since: '2026-12-01T00:00:00.000Z',
      });
      expect(sent).toContainEqual({
         token: `Bearer ${bob.accessToken}`,
         since: '2026-12-05T00:00:00.000Z',
      });
   });

   it("saves each account's new cursor separately", async () => {
      const alice = addAllegroUser('alice');
      const bob = addAllegroUser('bob');
      // Orders not prepared yet aren't stored, so no pending order holds the cursors.
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('alice-1', {
                  fulfillmentStatus: 'NEW',
                  updatedAt: '2026-12-02T10:00:00.000Z',
               }),
            ],
         },
         bob: {
            token: bob.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('bob-1', {
                  fulfillmentStatus: 'NEW',
                  updatedAt: '2026-12-07T10:00:00.000Z',
               }),
            ],
         },
      });

      await pendingOrders();

      expect(cursorOf('alice')).toBe('2026-12-02T10:00:00.000Z');
      expect(cursorOf('bob')).toBe('2026-12-07T10:00:00.000Z');
   });

   it('holds every cursor at the oldest pending order and moves on once it is done', async () => {
      const alice = addAllegroUser('alice');
      const bob = addAllegroUser('bob');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('old', { updatedAt: '2026-12-02T10:00:00.000Z' }),
               rawOrder('new', { updatedAt: '2026-12-05T10:00:00.000Z' }),
            ],
         },
         bob: {
            token: bob.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('bob-1', { updatedAt: '2026-12-07T10:00:00.000Z' }),
            ],
         },
      });

      await pendingOrders();
      expect(cursorOf('alice')).toBe('2026-12-02T10:00:00.000Z');
      expect(cursorOf('bob')).toBe('2026-12-02T10:00:00.000Z');

      await db
         .update(ordersTable)
         .set({ status: 'FULFILLED' })
         .where(eq(ordersTable.externalId, 'old'));
      await pendingOrders();
      expect(cursorOf('alice')).toBe('2026-12-05T10:00:00.000Z');
      expect(cursorOf('bob')).toBe('2026-12-05T10:00:00.000Z');

      await db.update(ordersTable).set({ status: 'FULFILLED' });
      await pendingOrders();
      expect(cursorOf('alice')).toBe('2026-12-05T10:00:00.000Z');
      expect(cursorOf('bob')).toBe('2026-12-07T10:00:00.000Z');
   });

   it('returns the notes, and null when there are none', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('noted', {
                  buyerNote: 'Please hurry',
                  sellerNote: 'Fragile',
               }),
               rawOrder('plain'),
            ],
         },
      });

      const orders = await pendingOrders();

      expect(orders).toHaveLength(2);
      expect(orders).toContainEqual(
         expect.objectContaining({
            externalId: 'noted',
            buyerNote: 'Please hurry',
            sellerNote: 'Fragile',
         }),
      );
      expect(orders).toContainEqual(
         expect.objectContaining({
            externalId: 'plain',
            buyerNote: null,
            sellerNote: null,
         }),
      );
   });

   it('picks up a note edited later on any pending order, although updatedAt stays the same', async () => {
      const alice = addAllegroUser('alice');
      const pullWithNote = async (sellerNote: string | null) => {
         fakeAllegro({
            alice: {
               token: alice.accessToken!,
               offers: ['offer-1'],
               orders: [
                  rawOrder('old', {
                     sellerNote,
                     updatedAt: '2026-12-02T10:00:00.000Z',
                  }),
                  rawOrder('new', { updatedAt: '2026-12-05T10:00:00.000Z' }),
               ],
            },
         });
         const orders = await pendingOrders();

         return orders.find((order) => order.externalId === 'old')?.sellerNote;
      };

      expect(await pullWithNote(null)).toBeNull();
      expect(await pullWithNote('Fragile')).toBe('Fragile');
      expect(await pullWithNote(null)).toBeNull();
      expect(await db.select().from(ordersTable)).toHaveLength(2);
   });

   it('fills in notes of pending orders saved behind the cursor on the second pull', async () => {
      const alice = addAllegroUser('alice');
      const pullWithNote = async (sellerNote: string | null) => {
         fakeAllegro({
            alice: {
               token: alice.accessToken!,
               offers: ['offer-1'],
               orders: [
                  rawOrder('old', {
                     sellerNote,
                     updatedAt: '2026-12-02T10:00:00.000Z',
                  }),
               ],
            },
         });
         const [order] = await pendingOrders();

         return order.sellerNote;
      };

      await pullWithNote(null);
      // As left by versions that moved the cursor past pending orders.
      saveCursor('alice', 'processingOrders', {
         lastSyncUpdatedAt: new Date('2026-12-10T00:00:00.000Z'),
      });

      expect(await pullWithNote('Fragile')).toBeNull();
      expect(await pullWithNote('Fragile')).toBe('Fragile');
   });

   it('saves and refreshes more orders than SQLite allows in one lookup', async () => {
      const alice = addAllegroUser('alice');
      const orders = Array.from({ length: 2500 }, (_, i) =>
         rawOrder(`order-${i}`, {
            // Every tenth buyer orders twice, so customers are shared across batches.
            buyerLogin: `buyer-${i % 2250}`,
            sellerNote: i === 2499 ? 'Last one' : null,
         }),
      );
      fakeAllegro({
         alice: { token: alice.accessToken!, offers: ['offer-1'], orders },
      });

      expect(await pendingOrders()).toHaveLength(2500);

      orders[0] = rawOrder('order-0', {
         buyerLogin: 'buyer-0',
         sellerNote: 'First one',
      });
      const refreshed = await pendingOrders();

      expect(refreshed).toHaveLength(2500);
      expect(
         refreshed
            .flatMap((order) => (order.sellerNote ? [order.sellerNote] : []))
            .sort((a, b) => a.localeCompare(b)),
      ).toEqual(['First one', 'Last one']);
      expect(await db.select().from(ordersTable)).toHaveLength(2500);
      expect(await db.select().from(customersTable)).toHaveLength(2250);
   }, 60_000);

   it('does not store an order twice when it is pulled again', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [rawOrder('order-1')],
         },
      });

      await pendingOrders();
      const orders = await pendingOrders();

      expect(orders.map((order) => order.externalId)).toEqual(['order-1']);
      expect(await db.select().from(ordersTable)).toHaveLength(1);
   });

   it('reuses one customer for two orders from the same buyer', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('order-1', { buyerLogin: 'same-buyer' }),
               rawOrder('order-2', { buyerLogin: 'same-buyer' }),
            ],
         },
      });

      const orders = await pendingOrders();

      expect(orders).toHaveLength(2);
      expect(orders[0].customerId).toBe(orders[1].customerId);
   });

   it('keeps returning stored PROCESSING orders when Allegro has nothing new', async () => {
      const alice = addAllegroUser('alice');
      const api = {
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [rawOrder('order-1')],
         },
      };
      fakeAllegro(api);
      await pendingOrders();

      api.alice.orders = [];
      fakeAllegro(api);

      const orders = await pendingOrders();
      expect(orders.map((order) => order.externalId)).toEqual(['order-1']);
   });

   it('does not save orders still waiting for the seller and holds the cursor at them', async () => {
      const alice = addAllegroUser('alice');
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('waiting', {
                  fulfillmentStatus: 'NEW',
                  updatedAt: '2026-12-03T10:00:00.000Z',
               }),
            ],
         },
      });

      await expect(pendingOrders()).resolves.toEqual([]);
      expect(await db.select().from(ordersTable)).toHaveLength(0);
      expect(cursorOf('alice')).toBe('2026-12-03T10:00:00.000Z');
   });

   it('refreshes an expired access token and stores the new one', async () => {
      const newToken = allegroJwt('alice');
      addAllegroUser('alice', {
         accessToken: allegroJwt('alice', { expiresIn: -60 }),
         refreshToken: allegroJwt('alice'),
      });
      const { fetchMock } = fakeAllegro({
         alice: {
            token: newToken,
            offers: ['offer-1'],
            orders: [rawOrder('order-1')],
         },
      });
      const allegroApi = fetchMock.getMockImplementation()!;
      fetchMock.mockImplementation(async (input, init) =>
         new Request(input, init).url === 'https://allegro.pl/auth/oauth/token'
            ? jsonResponse({
                 access_token: newToken,
                 token_type: 'bearer',
                 refresh_token: allegroJwt('alice'),
                 expires_in: 43_199,
                 jti: 'jti',
              })
            : allegroApi(input, init),
      );

      const orders = await pendingOrders();

      expect(orders.map((order) => order.externalId)).toEqual(['order-1']);
      expect(storedUser('alice').accessToken).toBe(newToken);
   });

   it('answers 502 with the Allegro error and saves nothing when one account fails', async () => {
      const alice = addAllegroUser('alice');
      addAllegroUser('bob'); // the fake API does not know bob's token, so it answers 401
      fakeAllegro({
         alice: {
            token: alice.accessToken!,
            offers: ['offer-1'],
            orders: [
               rawOrder('alice-1', { updatedAt: '2026-12-02T10:00:00.000Z' }),
            ],
         },
      });

      const response = await pullPending();
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(502);
      expect(body.data).toBeNull();
      // The outer error is ours (502); Allegro's own answer is nested in `cause`.
      expect(body.error).toEqual({
         code: 'UNAVAILABLE',
         message: 'Failed to obtain orders.',
         source: 'upstream',
         provider: 'allegro',
         cause: {
            code: 'UNAUTHORIZED',
            message: 'NotAuthorizedException',
            source: 'upstream',
            provider: 'allegro',
            details: {
               originalStatus: 401,
               body: { errors: [{ code: 'NotAuthorizedException' }] },
            },
         },
      });
      expect(await db.select().from(ordersTable)).toHaveLength(0);
      expect(cursorOf('alice')).toBe(TEST_CONFIG.initialCursorUpdatedAtIsoDate);
      expect(cursorOf('bob')).toBe(TEST_CONFIG.initialCursorUpdatedAtIsoDate);
   });

   it('answers 422 BAD_DEVICE_CODE when an account must be authorized again', async () => {
      addAllegroUser('alice', {
         accessToken: allegroJwt('alice', { expiresIn: -60 }),
         refreshToken: allegroJwt('alice', { expiresIn: -60 }),
         deviceCode: { value: 'device', used: true },
      });
      const { fetchMock } = fakeAllegro({});

      const response = await pullPending();
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(422);
      expect(body.error).toMatchObject({
         code: 'UNPROCESSABLE',
         details: { reason: 'BAD_DEVICE_CODE' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('answers 504 with the network error as cause when Allegro cannot be reached', async () => {
      addAllegroUser('alice');
      const { fetchMock } = fakeAllegro({});
      fetchMock.mockImplementation(async () => {
         throw new TypeError('fetch failed', {
            cause: new Error('getaddrinfo ENOTFOUND api.allegro.pl'),
         });
      });

      const response = await pullPending();
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(504);
      expect(body.error).toEqual({
         code: 'UPSTREAM_TIMEOUT',
         message: 'Failed to obtain orders.',
         source: 'upstream',
         provider: 'allegro',
         cause: {
            name: 'TypeError',
            message: 'fetch failed',
            cause: {
               name: 'Error',
               message: 'getaddrinfo ENOTFOUND api.allegro.pl',
            },
         },
      });
      expect(cursorOf('alice')).toBe(TEST_CONFIG.initialCursorUpdatedAtIsoDate);
   });

   it('answers 422 BAD_DEVICE_CODE once when Allegro rejects a device code, then stops sending it', async () => {
      addAllegroUser('alice', {
         accessToken: null,
         deviceCode: { value: 'dead-code', used: false },
      });
      const { fetchMock } = fakeAllegro({});
      fetchMock.mockImplementation(async () =>
         jsonResponse({ error: 'Invalid device code' }, 400),
      );

      const first = await pullPending();
      const body = parseErrorBody(await first.json());

      expect(first.status).toBe(422);
      expect(body.error).toMatchObject({
         code: 'UNPROCESSABLE',
         provider: 'allegro',
         details: { reason: 'BAD_DEVICE_CODE' },
         cause: {
            code: 'UNAVAILABLE',
            message: 'Failed to obtain auth tokens.',
            cause: {
               code: 'VALIDATION',
               message: 'Invalid device code',
               details: {
                  originalStatus: 400,
                  body: { error: 'Invalid device code' },
               },
            },
         },
      });
      expect(storedUser('alice').deviceCode?.used).toBe(true);

      const second = await pullPending();

      expect(second.status).toBe(422);
      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   it('answers 422 BAD_DEVICE_CODE and clears the tokens when the seller revoked access', async () => {
      addAllegroUser('alice', {
         accessToken: allegroJwt('alice', { expiresIn: -60 }),
         refreshToken: allegroJwt('alice'),
      });
      const { fetchMock } = fakeAllegro({});
      fetchMock.mockImplementation(async () =>
         jsonResponse(
            {
               error: 'invalid_grant',
               error_description: 'Invalid refresh token',
            },
            400,
         ),
      );

      const response = await pullPending();
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(422);
      expect(body.error).toMatchObject({
         code: 'UNPROCESSABLE',
         details: { reason: 'BAD_DEVICE_CODE' },
         cause: {
            cause: {
               message: 'invalid_grant: Invalid refresh token',
               details: { originalStatus: 400 },
            },
         },
      });
      expect(storedUser('alice')).toMatchObject({
         accessToken: null,
         refreshToken: null,
      });
   });
});
