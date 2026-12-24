import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseErrorBody } from '../test/error-body';
import { testClient } from 'hono/testing';
import { app } from '../app';
import { backgroundDone } from '../helpers/in-background';
import { allegroJwt, fakeAllegro, rawOrder } from '@wae/allegro/testing';
import { jsonResponse } from '@wae/test';
import {
   addAllegroUser,
   allegroStore,
   deviceCodeAnswer,
   storedUser,
} from '../test/allegro';
import { connect as connectWithOrders, sync } from '../test/orders';

const client = testClient(app);
const accounts = client.allegro.accounts;

const tokensAnswer = (login: string, accessToken = allegroJwt(login)) =>
   jsonResponse({
      access_token: accessToken,
      token_type: 'bearer',
      refresh_token: allegroJwt(login),
      expires_in: 43_199,
      jti: 'jti',
   });

/** Fake Allegro auth: device codes, then answers queued per status check. */
function fakeAllegroAuth(checkAnswers: Array<() => Response> = []) {
   const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
         const url = new Request(input, init).url;

         if (url.startsWith('https://allegro.pl/auth/oauth/device')) {
            return deviceCodeAnswer();
         }
         if (url === 'https://allegro.pl/auth/oauth/token') {
            const next = checkAnswers.shift();
            if (next) {
               return next();
            }
         }

         return jsonResponse({ error: 'unexpected request' }, 500);
      },
   );

   vi.stubGlobal('fetch', fetchMock);

   return fetchMock;
}

const connect = (name: string) => accounts.$post({ json: { name } });
const check = (name: string) =>
   accounts[':name'].authorization.check.$post({ param: { name } });

const disconnect = (name: string) =>
   accounts[':name'].$delete({ param: { name } });
const channels = async () =>
   (await (await client.channel.$get()).json()).data ?? [];

// Connecting starts a sync, which fails where Allegro only answers sign-ins.
beforeEach(() => {
   vi.spyOn(console, 'error').mockReturnValue();
});

describe('Allegro accounts API', () => {
   it('GET /allegro/accounts lists no accounts at first', async () => {
      const response = await accounts.$get();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: [], error: null });
   });

   it('connects an account end to end: code, waiting, confirmed', async () => {
      fakeAllegroAuth([
         () => jsonResponse({ error: 'authorization_pending' }, 400),
         () => tokensAnswer('seller_login'),
      ]);

      const created = await connect('main-shop');
      expect(created.status).toBe(201);
      const { data: pending } = await created.json();
      expect(pending).toMatchObject({
         name: 'main-shop',
         status: 'AUTHORIZATION_PENDING',
         authorization: {
            userCode: 'ABCD1234',
            verificationUriComplete:
               'https://allegro.pl/skojarz-aplikacje?code=ABCD1234',
            interval: 5,
         },
      });

      const waiting = await (await check('main-shop')).json();
      expect(waiting.data?.status).toBe('AUTHORIZATION_PENDING');

      const confirmed = await (await check('main-shop')).json();
      expect(confirmed.data).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_login',
         authorization: null,
      });

      const list = await (await accounts.$get()).json();
      expect(list.data?.map((a) => [a.name, a.status])).toEqual([
         ['main-shop', 'CONNECTED'],
      ]);
   });

   it('finds accounts whose name has spaces and diacritics', async () => {
      fakeAllegroAuth([() => tokensAnswer('x')]);

      await connect('Sklep Łódź');
      const response = await check('Sklep Łódź');

      expect(response.status).toBe(200);
      expect((await response.json()).data?.status).toBe('CONNECTED');
   });

   it('answers 400 with a readable message for an invalid name', async () => {
      const fetchMock = fakeAllegroAuth();

      const response = await connect('shop/1');
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION');
      expect(body.error).toMatchObject({
         details: {
            issues: [
               expect.objectContaining({
                  message: expect.stringContaining('Use letters, digits'),
               }),
            ],
         },
      });
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('trims the name before saving it', async () => {
      fakeAllegroAuth();

      const response = await connect('  main-shop  ');

      expect(response.status).toBe(201);
      expect((await response.json()).data?.name).toBe('main-shop');
   });

   it('answers 400 when the name is missing', async () => {
      fakeAllegroAuth();

      // A raw request: the typed client won't send a body without a name.
      const response = await app.request('/allegro/accounts', {
         method: 'POST',
         headers: { 'content-type': 'application/json' },
         body: '{}',
      });

      expect(response.status).toBe(400);
   });

   it('answers 409 when the name is taken', async () => {
      addAllegroUser('main-shop');
      fakeAllegroAuth();

      const response = await connect('main-shop');
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(409);
      expect(body.error).toMatchObject({ code: 'CONFLICT', source: 'app' });
   });

   it('answers 502 with Allegro error nested when Allegro refuses to give a code', async () => {
      vi.stubGlobal(
         'fetch',
         vi.fn(async () => jsonResponse({ error: 'invalid_client' }, 401)),
      );

      const response = await connect('main-shop');
      const body = parseErrorBody(await response.json());

      expect(response.status).toBe(502);
      expect(body.error.cause).toMatchObject({
         code: 'UNAUTHORIZED',
         details: { originalStatus: 401, body: { error: 'invalid_client' } },
      });
      expect((await (await accounts.$get()).json()).data).toEqual([]);
   });

   it('shows a refused authorization as REAUTHORIZATION_REQUIRED, then reauthorizes it', async () => {
      fakeAllegroAuth([() => jsonResponse({ error: 'access_denied' }, 400)]);
      await connect('main-shop');

      const refused = await (await check('main-shop')).json();
      expect(refused.data).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'ACCESS_DENIED',
      });

      fakeAllegroAuth([() => tokensAnswer('seller_login')]);
      const again = await accounts[':name'].authorization.$post({
         param: { name: 'main-shop' },
      });
      expect(again.status).toBe(200);
      expect((await again.json()).data).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
         problem: null,
      });

      const confirmed = await (await check('main-shop')).json();
      expect(confirmed.data?.status).toBe('CONNECTED');
   });

   it('keeps an account pending and answers 504 when Allegro cannot be reached during a check', async () => {
      fakeAllegroAuth();
      await connect('main-shop');
      vi.stubGlobal(
         'fetch',
         vi.fn(async () => {
            throw new TypeError('fetch failed');
         }),
      );

      const response = await check('main-shop');

      expect(response.status).toBe(504);
      expect(storedUser('main-shop').deviceCode?.used).toBe(false);
   });

   it('answers 404 for an unknown account', async () => {
      fakeAllegroAuth();

      const responses = await Promise.all([
         check('ghost'),
         accounts[':name'].authorization.$post({ param: { name: 'ghost' } }),
         accounts[':name'].$delete({ param: { name: 'ghost' } }),
      ]);

      expect(responses.map((r) => r.status)).toEqual([404, 404, 404]);
   });

   it.each([
      ['starting with a dash', '-shop'],
      ['too long', 'a'.repeat(41)],
      ['with an encoded slash', 'shop%2F1'],
   ])(
      'answers 400 for an account name in the path that is %s, without asking Allegro',
      async (_, name) => {
         const fetchMock = fakeAllegroAuth();
         const param = { param: { name } };

         const responses = await Promise.all([
            accounts[':name'].authorization.check.$post(param),
            accounts[':name'].authorization.$post(param),
            accounts[':name'].$delete(param),
         ]);

         for (const response of responses) {
            const body = parseErrorBody(await response.json());

            expect(response.status).toBe(400);
            expect(body.error.code).toBe('VALIDATION');
         }
         expect(fetchMock).not.toHaveBeenCalled();
      },
   );

   it('DELETE /allegro/accounts/:name disconnects only that account', async () => {
      addAllegroUser('alice');
      addAllegroUser('bob');

      const response = await accounts[':name'].$delete({
         param: { name: 'alice' },
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
         data: { name: 'alice' },
         error: null,
      });
      expect(
         (await (await accounts.$get()).json()).data?.map((a) => a.name),
      ).toEqual(['bob']);
   });
});

describe('the channel of an Allegro account', () => {
   it('is there once the seller confirms the account, without a sync', async () => {
      fakeAllegroAuth([
         () => jsonResponse({ error: 'authorization_pending' }, 400),
         () => tokensAnswer('seller_login'),
      ]);
      await connect('main-shop');

      await check('main-shop');
      expect(await channels()).toEqual([]);

      await check('main-shop');
      expect(await channels()).toMatchObject([
         { name: 'main-shop', lastSyncedAt: null, disabledAt: null },
      ]);
   });

   it('stays the only one when the account is checked again', async () => {
      fakeAllegroAuth([() => tokensAnswer('seller_login')]);
      await connect('main-shop');
      await check('main-shop');
      const before = await channels();

      expect((await check('main-shop')).status).toBe(200);
      expect(before).toHaveLength(1);
      expect(await channels()).toEqual([
         { ...before[0], updatedAt: expect.any(String) },
      ]);
   });

   it('keeps one name for a seller connected under two', async () => {
      fakeAllegroAuth([
         () => tokensAnswer('seller_login'),
         () => tokensAnswer('seller_login'),
      ]);
      await connect('b-shop');
      await check('b-shop');
      await connect('a-shop');
      await check('a-shop');

      // Whichever account is checked last.
      await check('b-shop');

      expect(await channels()).toMatchObject([{ name: 'a-shop' }]);
   });

   it('is the old one, enabled, when a shop is connected again', async () => {
      fakeAllegroAuth([
         () => tokensAnswer('seller_login'),
         () => tokensAnswer('seller_login'),
      ]);
      await connect('main-shop');
      await check('main-shop');
      const [old] = await channels();
      await disconnect('main-shop');
      expect(await channels()).toMatchObject([
         { id: old.id, disabledAt: expect.any(String) },
      ]);

      await connect('new-name');
      await check('new-name');

      expect(await channels()).toEqual([
         {
            ...old,
            name: 'new-name',
            connectedAt: expect.any(String),
            updatedAt: expect.any(String),
         },
      ]);
   });
});

/** Seller B, with one order, approves every code that is sent to Allegro. */
function sellerBApproves() {
   const token = allegroJwt('seller_b');
   const api = fakeAllegro({
      b: { token, orders: [rawOrder('order-b')], offers: ['offer-1'] },
   });
   const sentCodes = vi.fn(() => tokensAnswer('seller_b', token));

   vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
      new Request(input, init).url === 'https://allegro.pl/auth/oauth/token'
         ? Promise.resolve(sentCodes())
         : api.fetchMock(input, init),
   );

   return { sentCodes };
}

const savedOrders = async () =>
   (
      await (
         await client.order.worklist.$get({
            query: { finishedSince: '2026-01-01T00:00:00.000Z' },
         })
      ).json()
   ).data;

describe('an account whose code another seller approves', () => {
   it('gets no orders of that seller when a sync sends the code', async () => {
      vi.spyOn(console, 'error').mockReturnValue();
      addAllegroUser('x', {
         accessToken: allegroJwt('seller_a', { expiresIn: -60 }),
         allegroLogin: 'seller_a',
         deviceCode: { value: 'device-1', used: false },
      });
      const { sentCodes } = sellerBApproves();

      expect(await sync()).toEqual([
         { channel: 'x', error: expect.any(String) },
      ]);
      expect(await savedOrders()).toEqual([]);
      expect(await channels()).toMatchObject([
         { externalId: 'seller_a', name: 'x' },
      ]);

      await sync();
      expect(sentCodes).toHaveBeenCalledTimes(1);
      expect(await savedOrders()).toEqual([]);
      expect(await channels()).toHaveLength(1);
   });

   it('gives that seller no channel when the page checks the code', async () => {
      fakeAllegroAuth([
         () => tokensAnswer('seller_a'),
         () => tokensAnswer('seller_b'),
      ]);
      await connect('x');
      await check('x');
      await backgroundDone();
      const before = await channels();
      // Its tokens die, and staff ask for a new code.
      allegroStore.getState().clearTokens('x');
      await accounts[':name'].authorization.$post({ param: { name: 'x' } });

      const response = await check('x');

      expect(response.status).toBe(200);
      expect((await response.json()).data).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'OTHER_SELLER',
         allegroLogin: 'seller_a',
      });
      expect(before).toMatchObject([
         { externalId: 'seller_a', disabledAt: null },
      ]);
      expect(await channels()).toEqual(before);
   });
});

describe('the channel of a seller whose account is disconnected', () => {
   const SELLER = { allegroLogin: 'seller' };

   /** Two accounts of one seller. Returns their channel, synced through "a". */
   async function twoAccounts(b: Parameters<typeof addAllegroUser>[1] = {}) {
      const a = connectWithOrders('a', [rawOrder('order-1')], SELLER);
      addAllegroUser('b', { ...SELLER, ...b });
      fakeAllegro({ a });
      expect(await sync()).toEqual([{ channel: 'a', error: null }]);

      const [{ id: channelId }] = await channels();
      await client.channel.windows.$put({
         json: {
            channelId,
            cancellationWindow: '1h',
            retryWindow: '2h',
            shippingWindow: '3h',
         },
      });
      const [channel] = await channels();

      expect(channel).toMatchObject({
         name: 'a',
         syncCursor: expect.any(String),
         shippingWindow: 3 * 60 * 60,
         disabledAt: null,
      });

      return channel;
   }

   it('stays on under the name of their other account, until that one goes too', async () => {
      const channel = await twoAccounts();

      expect((await disconnect('a')).status).toBe(200);
      expect(await channels()).toEqual([
         { ...channel, name: 'b', updatedAt: expect.any(String) },
      ]);

      await disconnect('b');
      expect(await channels()).toEqual([
         {
            ...channel,
            name: 'b',
            disabledAt: expect.any(String),
            updatedAt: expect.any(String),
         },
      ]);
   });

   it('is disabled when both accounts are disconnected at the same time', async () => {
      const { id } = await twoAccounts();

      await Promise.all([disconnect('a'), disconnect('b')]);

      expect(await channels()).toMatchObject([
         { id, disabledAt: expect.any(String) },
      ]);
   });

   it('stays on when their other account has to be connected again', async () => {
      const { id } = await twoAccounts({ accessToken: null });
      const { data } = await (await accounts.$get()).json();
      expect(data).toMatchObject([
         { name: 'a', status: 'CONNECTED' },
         { name: 'b', status: 'REAUTHORIZATION_REQUIRED' },
      ]);

      await disconnect('a');

      expect(await channels()).toMatchObject([
         { id, name: 'b', disabledAt: null },
      ]);
   });

   it("leaves another seller's channel alone", async () => {
      fakeAllegro({
         alice: connectWithOrders('alice', []),
         bob: connectWithOrders('bob', []),
      });
      await sync();
      const [, bob] = await channels();

      await disconnect('alice');

      expect(await channels()).toEqual([
         expect.objectContaining({
            externalId: 'alice',
            disabledAt: expect.any(String),
         }),
         bob,
      ]);
      expect(bob).toMatchObject({ externalId: 'bob', disabledAt: null });
   });
});
