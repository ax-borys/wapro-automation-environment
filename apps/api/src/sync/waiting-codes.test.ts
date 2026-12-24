import type { FakeAccount } from '@wae/allegro/testing';
import {
   expiredToken,
   fakeAllegro,
   freshToken,
   rawOrder,
   tokenResponse,
} from '@wae/allegro/testing';
import { channelsTable, db } from '@wae/db';
import { formBody, jsonResponse } from '@wae/test';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { backgroundDone } from '../helpers/in-background';
import { addAllegroUser, deviceCodeAnswer, storedUser } from '../test/allegro';
import { deferred } from '../test/deferred';
import { sync } from '../test/orders';

const { allegro, channel } = testClient(app);
const { accounts } = allegro;

const LONG_AGO = new Date('2026-01-01T00:00:00.000Z');

type Answer = () => Response | Promise<Response>;

const refusedWith = (error: string) => () => jsonResponse({ error }, 400);

/**
 * Allegro with these sellers, by login. Every account that is added gets its own
 * code, which waits until the test says what Allegro answers for it. As on the
 * real one, a code gives tokens only once.
 */
function fakeSellers(sellers: Record<string, FakeAccount>) {
   const api = fakeAllegro(sellers);
   const answers = new Map<string, Answer>();
   const sentCodes: Array<string> = [];
   let codes = 0;

   vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);

      if (request.url.startsWith('https://allegro.pl/auth/oauth/device')) {
         codes += 1;
         return deviceCodeAnswer(`device-${codes}`);
      }
      if (request.url === 'https://allegro.pl/auth/oauth/token') {
         const code = formBody(await request.text()).device_code;
         sentCodes.push(code);

         return (answers.get(code) ?? refusedWith('authorization_pending'))();
      }

      return api.fetchMock(request);
   });

   const answerCode = (name: string, answer: Answer) =>
      answers.set(storedUser(name).deviceCode?.value ?? '', answer);

   /** The seller approves the account's code, which gives them a new token. */
   const approve = (name: string, login: string, until?: Promise<unknown>) => {
      const code = storedUser(name).deviceCode?.value ?? '';

      answers.set(code, async () => {
         answers.set(code, refusedWith('Invalid device code'));
         sellers[login].token = freshToken(login);
         await until;

         return tokenResponse(sellers[login].token, freshToken(login));
      });
   };

   return { ...api, answerCode, approve, sentCodes };
}

const seller = (orders: FakeAccount['orders'] = []): FakeAccount => ({
   token: 'none yet',
   orders,
   offers: ['offer-1'],
});

const add = (name: string) => accounts.$post({ json: { name } });
const askNewCode = (name: string) =>
   accounts[':name'].authorization.$post({ param: { name } });
const check = (name: string) =>
   accounts[':name'].authorization.check.$post({ param: { name } });

const accountOf = async (name: string) =>
   (await (await accounts.$get()).json()).data?.find(
      (account) => account.name === name,
   );

const shops = () => db.select().from(channelsTable);

const savedOrders = async () =>
   (
      await db.query.ordersTable.findMany({ orderBy: { externalId: 'asc' } })
   ).map(({ externalId }) => externalId);

/** The account's access ended, and its new code waits for the seller. */
async function waitWithoutAccess(name: string, login: string) {
   addAllegroUser(name, {
      accessToken: expiredToken(login),
      refreshToken: expiredToken(login),
      allegroLogin: login,
   });
   await askNewCode(name);
}

beforeEach(() => {
   vi.spyOn(console, 'error').mockReturnValue();
});

describe('a sync while a new account waits for approval', () => {
   it('connects its shop and saves its orders once the seller approved', async () => {
      const { approve } = fakeSellers({
         seller_a: seller([rawOrder('order-1')]),
      });
      await add('x');
      approve('x', 'seller_a');
      const before = new Date();

      expect(await sync()).toEqual([{ channel: 'x', error: null }]);

      expect(await accountOf('x')).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_a',
      });
      const [shop, ...others] = await shops();
      expect(others).toEqual([]);
      expect(shop).toMatchObject({ externalId: 'seller_a', disabledAt: null });
      expect(shop.connectedAt >= before).toBe(true);
      expect(await savedOrders()).toEqual(['order-1']);
   });

   it('leaves it waiting until then', async () => {
      const { approve } = fakeSellers({
         seller_a: seller([rawOrder('order-1')]),
      });
      await add('x');

      expect(await sync()).toEqual([]);
      expect(await accountOf('x')).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
      });
      expect(await shops()).toEqual([]);
      expect(console.error).not.toHaveBeenCalled();

      approve('x', 'seller_a');
      expect(await sync()).toEqual([{ channel: 'x', error: null }]);
      expect(await accountOf('x')).toMatchObject({ status: 'CONNECTED' });
      expect(await shops()).toMatchObject([{ externalId: 'seller_a' }]);
      expect(await savedOrders()).toEqual(['order-1']);
   });

   it('goes on with the others when checking one code fails', async () => {
      const { answerCode, approve } = fakeSellers({
         seller_b: seller([rawOrder('order-b')]),
      });
      await add('a');
      await add('b');
      answerCode('a', () => jsonResponse({ error: 'x' }, 503));
      approve('b', 'seller_b');

      expect(await sync()).toEqual([{ channel: 'b', error: null }]);
      expect(await savedOrders()).toEqual(['order-b']);
      expect(await accountOf('a')).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
      });
      expect(console.error).toHaveBeenCalledExactlyOnceWith(
         'Checking the code of a failed:',
         expect.any(Error),
      );
   });
});

/** Seller A's shop "x", synced once. */
async function connectedShop() {
   const a = seller([rawOrder('order-1')]);
   const api = fakeSellers({
      seller_a: a,
      seller_b: seller([rawOrder('order-b')]),
   });
   await add('x');
   api.approve('x', 'seller_a');
   await sync();
   a.orders = [
      ...a.orders,
      rawOrder('order-2', { updatedAt: '2026-12-05T10:00:00.000Z' }),
   ];
   // As if it was a while ago.
   await db.update(channelsTable).set({ connectedAt: LONG_AGO });
   const [shop] = await shops();
   api.sentCodes.length = 0;

   return { ...api, shop };
}

describe('a sync while an account that was connected before waits for approval', () => {
   it('turns the old shop on again when it was disconnected and added again', async () => {
      const { approve, ordersRequests, shop } = await connectedShop();
      await channel.windows.$put({
         json: {
            channelId: shop.id,
            cancellationWindow: '1h',
            retryWindow: '2h',
            shippingWindow: '3h',
         },
      });
      const [{ cancellationWindow, retryWindow, shippingWindow }] =
         await shops();
      await accounts[':name'].$delete({ param: { name: 'x' } });
      expect((await shops())[0].disabledAt).not.toBeNull();
      await add('x');
      approve('x', 'seller_a');
      const pullsBefore = ordersRequests().length;

      expect(await sync()).toEqual([{ channel: 'x', error: null }]);

      const [again, ...others] = await shops();
      expect(others).toEqual([]);
      expect(again).toMatchObject({
         id: shop.id,
         disabledAt: null,
         cancellationWindow,
         retryWindow,
         shippingWindow,
      });
      expect(shippingWindow).toBe(3 * 60 * 60);
      expect(again.connectedAt > LONG_AGO).toBe(true);
      // It went on from its old cursor, minus the overlap.
      expect(shop.syncCursor).not.toBeNull();
      const { searchParams } = new URL(
         ordersRequests()[pullsBefore].request.url,
      );
      expect(searchParams.get('updatedAt.gte')).toBe(
         '2026-12-01T09:50:00.000Z',
      );
      expect(await savedOrders()).toEqual(['order-1', 'order-2']);
   });

   it('gives it the new access, also when the old one still works', async () => {
      const { approve, sentCodes } = await connectedShop();
      const before = storedUser('x');
      await askNewCode('x');
      approve('x', 'seller_a');

      expect(await sync()).toEqual([{ channel: 'x', error: null }]);

      const after = storedUser('x');
      expect(sentCodes).toHaveLength(1);
      expect(after.deviceCode?.used).toBe(true);
      expect(after.accessToken).not.toBe(before.accessToken);
      expect(after.refreshToken).not.toBe(before.refreshToken);
      const [{ connectedAt }] = await shops();
      expect(connectedAt > LONG_AGO).toBe(true);
   });

   it('saves its orders when its access had expired', async () => {
      const { approve, sentCodes } = await connectedShop();
      await waitWithoutAccess('x', 'seller_a');
      approve('x', 'seller_a');

      expect(await sync()).toEqual([{ channel: 'x', error: null }]);
      expect(await savedOrders()).toEqual(['order-1', 'order-2']);
      expect(sentCodes).toHaveLength(1);
   });

   it('says that it waits for approval when it has no access', async () => {
      const { sentCodes } = await connectedShop();
      await waitWithoutAccess('x', 'seller_a');

      expect(await sync()).toEqual([
         {
            channel: 'x',
            error: 'The account "x" waits for approval on Allegro.',
         },
      ]);
      expect(sentCodes).toHaveLength(1);
      expect(await accountOf('x')).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
      });
   });

   it('refuses the access of another seller', async () => {
      const { approve, sentCodes } = await connectedShop();
      await waitWithoutAccess('x', 'seller_a');
      approve('x', 'seller_b');
      const failed = [
         {
            channel: 'x',
            error: 'The account "x" must be connected again.',
         },
      ];

      expect(await sync()).toEqual(failed);
      expect(await sync()).toEqual(failed);

      expect(await accountOf('x')).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'OTHER_SELLER',
         allegroLogin: 'seller_a',
      });
      expect(await shops()).toMatchObject([{ externalId: 'seller_a' }]);
      expect(await savedOrders()).toEqual(['order-1']);
      expect(sentCodes).toHaveLength(1);
   });
});

describe('a sync that finds a code nobody can approve any more', () => {
   it.each([
      ['refused', 'access_denied', 'ACCESS_DENIED'],
      ['expired', 'expired_token', 'CODE_EXPIRED'],
   ])(
      'gives the account the problem when it was %s, and sends it once',
      async (_, error, problem) => {
         const { answerCode, sentCodes } = fakeSellers({});
         await add('x');
         answerCode('x', refusedWith(error));

         expect(await sync()).toEqual([]);
         expect(await sync()).toEqual([]);

         expect(await accountOf('x')).toMatchObject({
            status: 'REAUTHORIZATION_REQUIRED',
            problem,
         });
         expect(await shops()).toEqual([]);
         expect(await savedOrders()).toEqual([]);
         expect(sentCodes).toHaveLength(1);
      },
   );

   it("doesn't send one that is past its date, and says so as the page's check does", async () => {
      const { sentCodes } = fakeSellers({});
      addAllegroUser('x', {
         accessToken: null,
         allegroLogin: 'seller_a',
         authProblem: 'TOKENS_REVOKED',
         deviceCode: {
            value: 'device-old',
            used: false,
            expiresAt: LONG_AGO.toISOString(),
         },
      });

      await sync();

      expect(sentCodes).toEqual([]);
      expect(await accountOf('x')).toMatchObject({ problem: 'CODE_EXPIRED' });
   });
});

describe('a code the page and a sync check at once', () => {
   it('is sent once, and the shop is connected and synced', async () => {
      const { approve, sentCodes } = fakeSellers({
         seller_a: seller([rawOrder('order-1')]),
      });
      await waitWithoutAccess('x', 'seller_a');
      const { promise, resolve } = deferred<null>();
      approve('x', 'seller_a', promise);

      const checking = check('x');
      await vi.waitFor(() => {
         expect(sentCodes).toHaveLength(1);
      });
      const syncing = sync();
      // Time enough for a sync that sends the code too, and is refused first.
      await new Promise((done) => {
         setTimeout(done, 200);
      });
      resolve(null);
      const checked = await (await checking).json();
      const synced = await syncing;
      await backgroundDone();

      expect({
         sent: sentCodes.length,
         status: checked.data?.status,
         problem: checked.data?.problem,
         synced,
      }).toEqual({
         sent: 1,
         status: 'CONNECTED',
         problem: null,
         synced: [{ channel: 'x', error: null }],
      });
      expect(await shops()).toMatchObject([
         {
            externalId: 'seller_a',
            disabledAt: null,
            lastSyncedAt: expect.any(Date),
         },
      ]);
      expect(await savedOrders()).toEqual(['order-1']);
   });
});
