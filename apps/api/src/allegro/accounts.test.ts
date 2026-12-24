import { describe, expect, it, vi } from 'vitest';
import { parseErrorBody } from '../test/error-body';
import { testClient } from 'hono/testing';
import { app } from '../app';
import { allegroJwt } from '@wae/allegro/testing';
import { jsonResponse } from '@wae/test';
import { addAllegroUser, storedUser } from '../test/allegro';

const client = testClient(app);
const accounts = client.allegro.accounts;

const deviceCodeAnswer = () =>
   jsonResponse({
      user_code: 'ABCD1234',
      device_code: 'device-1',
      expires_in: '3600',
      interval: '5',
      verification_uri: 'https://allegro.pl/skojarz-aplikacje',
      verification_uri_complete:
         'https://allegro.pl/skojarz-aplikacje?code=ABCD1234',
   });

const tokensAnswer = (login: string) =>
   jsonResponse({
      access_token: allegroJwt(login),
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
         { ...old, name: 'new-name', updatedAt: expect.any(String) },
      ]);
   });
});
