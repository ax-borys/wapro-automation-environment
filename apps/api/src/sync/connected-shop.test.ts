import type { FakeAccount } from '@wae/allegro/testing';
import {
   expiredToken,
   fakeAllegro,
   freshToken,
   rawOrder,
   tokenResponse,
} from '@wae/allegro/testing';
import { channelsTable, db } from '@wae/db';
import { notSyncedSince } from '@wae/kernel';
import { bearer, jsonResponse } from '@wae/test';
import { eq } from 'drizzle-orm';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { backgroundDone } from '../helpers/in-background';
import { addAllegroUser, deviceCodeAnswer } from '../test/allegro';
import { deferred } from '../test/deferred';
import { sync } from '../test/orders';

const { allegro, order } = testClient(app);
const { accounts } = allegro;

const seller = (
   login: string,
   orders: FakeAccount['orders'] = [],
): FakeAccount => ({ token: freshToken(login), orders, offers: ['offer-1'] });

const down = () => jsonResponse({ errors: [{ message: 'Down.' }] }, 503);

/** Allegro with these sellers, by login, who can also approve codes. */
function fakeSellers(sellers: Record<string, FakeAccount>) {
   const api = fakeAllegro(sellers);
   const answer = api.fetchMock.getMockImplementation()!;
   const slow = new Map<string, Promise<unknown>>();
   /** null = whoever got the code refused. */
   let approver: string | null = null;
   let isDown = false;

   api.fetchMock.mockImplementation(async (input, init) => {
      // Not a new Request(): that would use up the body of this one.
      const url = input instanceof Request ? input.url : String(input);

      if (url.startsWith('https://allegro.pl/auth/oauth/device')) {
         return deviceCodeAnswer();
      }
      if (url === 'https://allegro.pl/auth/oauth/token') {
         return approver === null
            ? jsonResponse({ error: 'access_denied' }, 400)
            : tokenResponse(sellers[approver].token, freshToken(approver));
      }

      const token = input instanceof Request ? bearer(input) : undefined;
      const response = isDown ? down() : await answer(input, init);

      await slow.get(token ?? '');
      return response;
   });

   /** The page's check of the account's code, once someone answered it. */
   const checkCode = (name: string, answeredBy: string | null) => {
      approver = answeredBy;

      return accounts[':name'].authorization.check.$post({ param: { name } });
   };

   const connect = async (name: string, login: string) => {
      await accounts.$post({ json: { name } });

      return checkCode(name, login);
   };

   /** Allegro answers that seller only once the returned function is called. */
   const holdAnswers = (login: string) => {
      const { promise, resolve } = deferred<null>();
      const { token } = sellers[login];
      slow.set(token, promise);

      return () => {
         slow.delete(token);
         resolve(null);
      };
   };

   const goDown = () => {
      isDown = true;
   };

   /** The date each pull of the seller's new orders started at. */
   const pullsOf = (login: string) =>
      api.ordersRequests().flatMap(({ request }) => {
         const { searchParams } = new URL(request.url);

         // One with an end follows tracked orders.
         return bearer(request) === sellers[login].token &&
            !searchParams.has('updatedAt.lte')
            ? [searchParams.get('updatedAt.gte')]
            : [];
      });

   return { ...api, checkCode, connect, holdAnswers, goDown, pullsOf };
}

const disconnect = (name: string) =>
   accounts[':name'].$delete({ param: { name } });

const shopOf = async (login: string) => {
   const shop = await db.query.channelsTable.findFirst({
      where: { externalId: login },
   });

   if (!shop) {
      throw new Error(`${login} has no shop.`);
   }

   return shop;
};

/** Every saved order with the seller whose shop it's in. */
const savedOrders = async () => {
   const orders = await db.query.ordersTable.findMany({
      with: { channel: true },
      orderBy: { externalId: 'asc' },
   });

   return orders.map(({ id, externalId, channel }) => ({
      id,
      externalId,
      login: channel?.externalId,
   }));
};

const ordersOf = async (login: string) =>
   (await savedOrders()).flatMap((saved) =>
      saved.login === login ? [saved.externalId] : [],
   );

const HOURS_AGO = new Date(Date.now() - 4 * 60 * 60 * 1000);

/** As if the seller's shop was last connected and synced 4 hours ago. */
const makeLate = (login: string) =>
   db
      .update(channelsTable)
      .set({ lastSyncedAt: HOURS_AGO, connectedAt: HOURS_AGO })
      .where(eq(channelsTable.externalId, login));

beforeEach(() => {
   vi.spyOn(console, 'error').mockReturnValue();
});

describe('a sync whose account becomes another seller\'s', () => {
   it("saves nothing in the first seller's shop", async () => {
      const a = seller('seller_a', [rawOrder('order-a')]);
      const b = seller('seller_b', [
         rawOrder('order-b', { updatedAt: '2026-12-05T10:00:00.000Z' }),
      ]);
      const { connect, pushes } = fakeSellers({ seller_a: a, seller_b: b });

      await connect('x', 'seller_a');
      await sync();
      const { syncCursor } = await shopOf('seller_a');

      // A change for the next sync to send first, which takes a while.
      a.answerPush = down;
      const [{ id: orderId }] = await savedOrders();
      await order['shipping-status'].$put({
         json: { orderId, status: 'READY' },
      });
      await backgroundDone();
      const pushed = deferred<Response>();
      a.answerPush = () => pushed.promise;

      const syncing = sync();
      await vi.waitFor(() => {
         expect(pushes()).toHaveLength(2);
      });
      await disconnect('x');
      await connect('x', 'seller_b');
      pushed.resolve(new Response(null, { status: 204 }));

      expect({
         result: await syncing,
         orders: await ordersOf('seller_a'),
         syncCursor: (await shopOf('seller_a')).syncCursor,
      }).toEqual({
         result: [
            { channel: 'x', error: expect.stringContaining('another Allegro') },
         ],
         orders: ['order-a'],
         syncCursor,
      });

      await sync();
      expect(await savedOrders()).toMatchObject([
         { externalId: 'order-a', login: 'seller_a' },
         { externalId: 'order-b', login: 'seller_b' },
      ]);
   });
});

describe('a shop that was just connected', () => {
   it('is synced in the background, and not late, when it was away for hours', async () => {
      const a = seller('seller_a', [rawOrder('order-1')]);
      const { connect, holdAnswers } = fakeSellers({ seller_a: a });
      await connect('x', 'seller_a');
      await backgroundDone();
      await disconnect('x');
      await makeLate('seller_a');
      a.orders = [...a.orders, rawOrder('order-2')];
      const answerNow = holdAnswers('seller_a');

      const response = await connect('x', 'seller_a');

      expect(response.status).toBe(200);
      expect((await response.json()).data?.status).toBe('CONNECTED');
      const connected = await shopOf('seller_a');
      expect(connected.lastSyncedAt).toEqual(HOURS_AGO);
      expect(connected.connectedAt > HOURS_AGO).toBe(true);
      expect(notSyncedSince(connected)).toBeNull();
      expect(await ordersOf('seller_a')).toEqual(['order-1']);

      answerNow();
      await backgroundDone();
      const synced = await shopOf('seller_a');
      expect(await ordersOf('seller_a')).toEqual(['order-1', 'order-2']);
      expect(synced.lastSyncedAt && synced.lastSyncedAt > HOURS_AGO).toBe(true);
   });

   it('is synced when its access had expired', async () => {
      const a = seller('seller_a', [rawOrder('order-1')]);
      const { checkCode, connect } = fakeSellers({ seller_a: a });
      await connect('x', 'seller_a');
      await backgroundDone();
      await makeLate('seller_a');
      addAllegroUser('x', {
         accessToken: expiredToken('seller_a'),
         refreshToken: expiredToken('seller_a'),
         allegroLogin: 'seller_a',
      });
      a.orders = [...a.orders, rawOrder('order-2')];

      await accounts[':name'].authorization.$post({ param: { name: 'x' } });
      await checkCode('x', 'seller_a');
      await backgroundDone();

      const { connectedAt, lastSyncedAt } = await shopOf('seller_a');
      expect(connectedAt > HOURS_AGO).toBe(true);
      expect(lastSyncedAt && lastSyncedAt > HOURS_AGO).toBe(true);
      expect(await ordersOf('seller_a')).toEqual(['order-1', 'order-2']);
   });

   it("doesn't wait for a sync of all shops that began without it", async () => {
      const { connect, holdAnswers, pullsOf } = fakeSellers({
         seller_a: seller('seller_a'),
         seller_b: seller('seller_b', [rawOrder('order-b')]),
      });
      await connect('a', 'seller_a');
      await backgroundDone();
      const answerNow = holdAnswers('seller_a');
      const syncing = sync();
      await vi.waitFor(() => {
         expect(pullsOf('seller_a')).toHaveLength(2);
      });

      await connect('b', 'seller_b');
      await backgroundDone();
      expect(await ordersOf('seller_b')).toEqual(['order-b']);
      expect((await shopOf('seller_b')).lastSyncedAt).not.toBeNull();

      answerNow();
      expect(await syncing).toEqual([{ channel: 'a', error: null }]);
   });

   it('is synced again after a sync of it that is running', async () => {
      const a = seller('seller_a');
      const { checkCode, connect, holdAnswers, pullsOf } = fakeSellers({
         seller_a: a,
      });
      await connect('x', 'seller_a');
      await backgroundDone();
      a.orders = [rawOrder('order-1', { updatedAt: '2026-12-05T10:00:00.000Z' })];
      const answerNow = holdAnswers('seller_a');
      const syncing = sync();
      await vi.waitFor(() => {
         expect(pullsOf('seller_a')).toHaveLength(2);
      });

      await accounts[':name'].authorization.$post({ param: { name: 'x' } });
      await checkCode('x', 'seller_a');
      // Time enough for a sync that doesn't wait.
      await new Promise((done) => {
         setTimeout(done, 200);
      });
      expect(pullsOf('seller_a')).toHaveLength(2);

      answerNow();
      await syncing;
      await backgroundDone();
      // From the cursor the first one saved, minus the overlap.
      expect(pullsOf('seller_a')).toHaveLength(3);
      expect(pullsOf('seller_a')[2]).toBe('2026-12-05T09:50:00.000Z');
   });

   it('stays connected when Allegro is down for the sync', async () => {
      const { connect, goDown } = fakeSellers({
         seller_a: seller('seller_a', [rawOrder('order-1')]),
      });
      await connect('x', 'seller_a');
      await backgroundDone();
      await disconnect('x');
      await makeLate('seller_a');
      const before = await shopOf('seller_a');
      goDown();

      const response = await connect('x', 'seller_a');
      await backgroundDone();

      expect(response.status).toBe(200);
      const after = await shopOf('seller_a');
      expect(before.syncCursor).not.toBeNull();
      expect(after).toMatchObject({
         syncCursor: before.syncCursor,
         lastSyncedAt: HOURS_AGO,
         disabledAt: null,
      });
      expect(after.connectedAt > HOURS_AGO).toBe(true);
      expect(console.error).toHaveBeenCalledWith(
         'Syncing x failed:',
         expect.any(Error),
      );
   });

   it("isn't synced when its account is only checked again", async () => {
      const { checkCode, connect, requests } = fakeSellers({
         seller_a: seller('seller_a'),
      });
      await connect('x', 'seller_a');
      await backgroundDone();
      await makeLate('seller_a');
      const requestsBefore = requests.length;

      const response = await checkCode('x', 'seller_a');
      await backgroundDone();

      expect((await response.json()).data?.status).toBe('CONNECTED');
      expect(requests).toHaveLength(requestsBefore);
      expect(await shopOf('seller_a')).toMatchObject({
         connectedAt: HOURS_AGO,
         lastSyncedAt: HOURS_AGO,
      });
   });

   it.each([
      ['the new code is refused', null],
      ['another seller approves the new code', 'seller_b'],
   ])(
      "isn't synced when its access still works and %s",
      async (_, answeredBy) => {
         const { checkCode, connect, pullsOf } = fakeSellers({
            seller_a: seller('seller_a'),
            seller_b: seller('seller_b'),
         });
         await connect('x', 'seller_a');
         await backgroundDone();
         await makeLate('seller_a');
         await accounts[':name'].authorization.$post({ param: { name: 'x' } });

         const response = await checkCode('x', answeredBy);
         await backgroundDone();

         expect(response.status).toBe(200);
         expect((await response.json()).data).toMatchObject({
            status: 'CONNECTED',
            allegroLogin: 'seller_a',
         });
         expect({
            pulls: pullsOf('seller_a').length,
            shop: await shopOf('seller_a'),
         }).toMatchObject({
            pulls: 1,
            shop: { connectedAt: HOURS_AGO, lastSyncedAt: HOURS_AGO },
         });
         expect(await db.$count(channelsTable)).toBe(1);
      },
   );
});
