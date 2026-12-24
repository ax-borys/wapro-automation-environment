import { describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { AppError } from '@wae/error';
import {
   accountNameSchema,
   checkAuthorization,
   connectAccount,
   disconnectAccount,
   getAccount,
   getAccounts,
   reauthorizeAccount,
} from './index';
import { obtainAccessToken } from '../auth';
import { store } from '../store/store';
import { saveTokens } from '../auth/utils/save-tokens';
import { AllegroError } from '../error/allegro-error';
import { formBody, jsonResponse, mockFetch } from '@wae/test';
import {
   allegroJwt,
   BASIC_AUTH,
   expiredToken,
   freshToken,
   makeUser,
   TEST_CONFIG,
   tokenResponse,
} from '../testing';

const deviceCodeAnswer = (n = 1) =>
   jsonResponse({
      user_code: `USER${n}`,
      device_code: `device-${n}`,
      expires_in: '3600',
      interval: '5',
      verification_uri: 'https://allegro.pl/skojarz-aplikacje',
      verification_uri_complete: `https://allegro.pl/skojarz-aplikacje?code=USER${n}`,
   });

const user = (name: string) => store.getState().getUserByName(name);

const obtain = (name: string, allegroLogin = name) =>
   obtainAccessToken({ name, allegroLogin });

async function rejection(promise: Promise<unknown>) {
   try {
      await promise;
   } catch (error) {
      if (error instanceof AppError || error instanceof AllegroError) {
         return error;
      }
      throw error;
   }
   throw new Error('Expected the promise to reject');
}

const pendingUser = (name: string, overrides = {}) =>
   makeUser(name, {
      deviceCode: {
         value: `device-${name}`,
         used: false,
         userCode: 'ABC',
         verificationUri: 'https://allegro.pl/skojarz-aplikacje',
         verificationUriComplete:
            'https://allegro.pl/skojarz-aplikacje?code=ABC',
         expiresAt: new Date(Date.now() + 600_000).toISOString(),
         interval: 5,
      },
      ...overrides,
   });

describe('accountNameSchema', () => {
   it('trims the name', () => {
      expect(v.parse(accountNameSchema, '  main shop  ')).toBe('main shop');
   });

   it('accepts letters with Polish diacritics, digits, spaces, dots, dashes and underscores', () => {
      expect(v.parse(accountNameSchema, 'Sklep Łódź_2.main-1')).toBe(
         'Sklep Łódź_2.main-1',
      );
   });

   it.each([
      ['empty', ''],
      ['only spaces', '   '],
      ['too long', 'a'.repeat(41)],
      ['with a slash', 'shop/1'],
      ['starting with a dash', '-shop'],
      ['not a string', 42],
   ])('rejects a name that is %s', (_, name) => {
      expect(v.safeParse(accountNameSchema, name).success).toBe(false);
   });
});

describe('connectAccount', () => {
   it('asks Allegro for a device code and adds a pending account', async () => {
      const { requests } = mockFetch(() => deviceCodeAnswer());

      const account = await connectAccount('main-shop');

      expect(requests).toHaveLength(1);
      const url = new URL(requests[0].request.url);
      expect(url.origin + url.pathname).toBe(
         'https://allegro.pl/auth/oauth/device',
      );
      expect(requests[0].request.headers.get('Authorization')).toBe(BASIC_AUTH);
      expect(requests[0].request.headers.get('User-Agent')).toBe(
         TEST_CONFIG.userAgent,
      );

      expect(account).toEqual({
         name: 'main-shop',
         status: 'AUTHORIZATION_PENDING',
         allegroLogin: null,
         connectedUntil: null,
         authorization: {
            userCode: 'USER1',
            verificationUri: 'https://allegro.pl/skojarz-aplikacje',
            verificationUriComplete:
               'https://allegro.pl/skojarz-aplikacje?code=USER1',
            expiresAt: expect.any(String),
            interval: 5,
         },
         problem: null,
      });

      const expiresIn =
         new Date(account.authorization!.expiresAt!).getTime() - Date.now();
      expect(expiresIn).toBeGreaterThan(3_590_000);
      expect(expiresIn).toBeLessThanOrEqual(3_600_000);
   });

   it('rejects a name that is already used with CONFLICT, without asking Allegro', async () => {
      store.getState().setUser(makeUser('main-shop', { refreshToken: 'r' }));
      const { fetchMock } = mockFetch(() => deviceCodeAnswer());

      const error = await rejection(connectAccount('main-shop'));

      expect(error).toBeInstanceOf(AppError);
      expect(error.code).toBe('CONFLICT');
      expect(fetchMock).not.toHaveBeenCalled();
      expect(user('main-shop')?.refreshToken).toBe('r');
   });

   it('adds nothing when Allegro fails', async () => {
      mockFetch(() => jsonResponse({ error: 'invalid_client' }, 401));

      const error = await rejection(connectAccount('main-shop'));

      expect(error).toBeInstanceOf(AllegroError);
      expect(getAccounts()).toEqual([]);
   });
});

describe('reauthorizeAccount', () => {
   it('gives an account a new code and keeps its tokens', async () => {
      const refresh = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            refreshToken: refresh,
            allegroLogin: 'alice_login',
            authProblem: 'TOKENS_REVOKED',
         }),
      );
      mockFetch(() => deviceCodeAnswer(7));

      const account = await reauthorizeAccount('alice');

      expect(account).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
         allegroLogin: 'alice_login',
         authorization: { userCode: 'USER7' },
         problem: null,
      });
      expect(user('alice')).toMatchObject({
         refreshToken: refresh,
         authProblem: null,
         deviceCode: { value: 'device-7', used: false },
      });
   });

   it('rejects an unknown account with NOT_FOUND without asking Allegro', async () => {
      const { fetchMock } = mockFetch(() => deviceCodeAnswer());

      const error = await rejection(reauthorizeAccount('ghost'));

      expect(error.code).toBe('NOT_FOUND');
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('keeps the old code when Allegro fails', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => jsonResponse({ error: 'x' }, 503));

      await expect(reauthorizeAccount('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(user('alice')?.deviceCode?.value).toBe('device-alice');
   });
});

describe('checkAuthorization', () => {
   it('connects the account once the seller confirmed the code', async () => {
      store.getState().setUser(pendingUser('alice'));
      const access = freshToken('alice_login');
      const refresh = freshToken('alice_login');
      const { requests } = mockFetch(() => tokenResponse(access, refresh));

      const { account } = await checkAuthorization('alice');

      expect(formBody(requests[0].body)).toEqual({
         grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
         device_code: 'device-alice',
      });
      expect(account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'alice_login',
         connectedUntil: expect.any(String),
         authorization: null,
         problem: null,
      });
      expect(user('alice')).toMatchObject({
         accessToken: access,
         refreshToken: refresh,
         deviceCode: { used: true },
      });
   });

   it('stays pending while the seller has not confirmed', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => jsonResponse({ error: 'authorization_pending' }, 400));

      const { account } = await checkAuthorization('alice');

      expect(account.status).toBe('AUTHORIZATION_PENDING');
      expect(user('alice')?.deviceCode?.used).toBe(false);
   });

   it('stays pending and waits 5 seconds longer between checks when Allegro asks to slow down', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => jsonResponse({ error: 'slow_down' }, 400));

      const { account } = await checkAuthorization('alice');

      expect(account).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
         authorization: { interval: 10 },
      });
   });

   it.each([
      ['access_denied', 'ACCESS_DENIED'],
      ['Invalid device code', 'CODE_REJECTED'],
      ['expired_token', 'CODE_EXPIRED'],
   ])(
      'needs reauthorization when Allegro answers "%s"',
      async (allegroError, problem) => {
         store.getState().setUser(pendingUser('alice'));
         mockFetch(() => jsonResponse({ error: allegroError }, 400));

         const { account } = await checkAuthorization('alice');

         expect(account).toMatchObject({
            status: 'REAUTHORIZATION_REQUIRED',
            problem,
            authorization: null,
         });
         expect(user('alice')?.deviceCode?.used).toBe(true);
      },
   );

   it('treats a code past its expiry as expired without asking Allegro', async () => {
      store.getState().setUser(
         pendingUser('alice', {
            deviceCode: {
               value: 'device-alice',
               used: false,
               expiresAt: new Date(Date.now() - 1000).toISOString(),
            },
         }),
      );
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      const { account } = await checkAuthorization('alice');

      expect(account).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'CODE_EXPIRED',
      });
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it.each([
      ['Allegro is down', () => jsonResponse({ error: 'x' }, 503)],
      [
         'the network fails',
         () => {
            throw new TypeError('fetch failed');
         },
      ],
   ])('throws and keeps the code waiting when %s', async (_, answer) => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(answer);

      await expect(checkAuthorization('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(getAccount('alice').status).toBe('AUTHORIZATION_PENDING');
   });

   it('returns the account without asking Allegro when no code is waiting', async () => {
      store
         .getState()
         .setUser(makeUser('alice', { refreshToken: freshToken('alice') }));
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      await expect(checkAuthorization('alice')).resolves.toMatchObject({
         account: { status: 'CONNECTED' },
      });
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('rejects an unknown account with NOT_FOUND', async () => {
      mockFetch(() => tokenResponse('a', 'r'));

      expect((await rejection(checkAuthorization('ghost'))).code).toBe(
         'NOT_FOUND',
      );
   });

   it('connects only the confirmed account', async () => {
      store.getState().setUser(pendingUser('alice'));
      store.getState().setUser(pendingUser('bob'));
      mockFetch(() => tokenResponse(freshToken('alice'), freshToken('alice')));

      await checkAuthorization('alice');

      expect(getAccount('alice').status).toBe('CONNECTED');
      expect(getAccount('bob').status).toBe('AUTHORIZATION_PENDING');
   });
});

/** An account of seller A whose tokens expired. */
const dead = () => ({
   accessToken: expiredToken('seller_a'),
   refreshToken: expiredToken('seller_a'),
   allegroLogin: 'seller_a',
});

const approvedBy = (login: string) => {
   const tokens = { access: freshToken(login), refresh: freshToken(login) };

   return {
      ...mockFetch(() => tokenResponse(tokens.access, tokens.refresh)),
      tokens,
   };
};

describe('the seller who approved a code', () => {
   const refused = {
      status: 'REAUTHORIZATION_REQUIRED',
      problem: 'OTHER_SELLER',
      allegroLogin: 'seller_a',
   };

   it('is refused when it is another one, and nothing of theirs is stored', async () => {
      const tokens = dead();
      store.getState().setUser(pendingUser('x', tokens));
      const { fetchMock } = approvedBy('seller_b');

      expect((await checkAuthorization('x')).account).toMatchObject(refused);
      expect(user('x')).toMatchObject({ ...tokens, deviceCode: { used: true } });

      expect((await checkAuthorization('x')).account).toMatchObject(refused);
      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   it('is refused when it is another one, but the account stays connected while its tokens work', async () => {
      const tokens = {
         accessToken: freshToken('seller_a'),
         refreshToken: freshToken('seller_a'),
         allegroLogin: 'seller_a',
      };
      store.getState().setUser(pendingUser('x', tokens));
      approvedBy('seller_b');

      expect((await checkAuthorization('x')).account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_a',
         problem: null,
      });
      expect(user('x')).toMatchObject({
         ...tokens,
         authProblem: 'OTHER_SELLER',
      });
   });

   it('is accepted when it is the same one', async () => {
      store.getState().setUser(pendingUser('x', dead()));
      const { tokens } = approvedBy('seller_a');

      expect((await checkAuthorization('x')).account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_a',
         problem: null,
      });
      expect(user('x')).toMatchObject({
         accessToken: tokens.access,
         refreshToken: tokens.refresh,
         authProblem: null,
      });
   });

   it('is accepted when it is the same one, after another one was refused', async () => {
      store.getState().setUser(pendingUser('x', dead()));
      approvedBy('seller_b');
      await checkAuthorization('x');

      mockFetch(() => deviceCodeAnswer(2));
      await reauthorizeAccount('x');
      approvedBy('seller_a');

      expect((await checkAuthorization('x')).account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_a',
         problem: null,
      });
      expect(user('x')?.authProblem).toBeNull();
   });

   it('becomes the seller of a new account', async () => {
      store.getState().setUser(pendingUser('x'));
      approvedBy('seller_b');

      expect((await checkAuthorization('x')).account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'seller_b',
      });
   });

   it('is refused when only the old tokens say the seller', async () => {
      store
         .getState()
         .setUser(pendingUser('x', { ...dead(), allegroLogin: undefined }));
      approvedBy('seller_b');

      expect((await checkAuthorization('x')).account).toMatchObject(refused);
   });

   it.each([
      ['the account', 'seller_a'],
      ['only the old tokens', undefined],
   ])(
      'keeps the seller %s had when the new tokens don\'t say one',
      async (_, allegroLogin) => {
         store
            .getState()
            .setUser(pendingUser('x', { ...dead(), allegroLogin }));
         const access = allegroJwt('', { user_name: undefined });
         const refresh = allegroJwt('', { user_name: undefined });
         mockFetch(() => tokenResponse(access, refresh));

         expect((await checkAuthorization('x')).account).toMatchObject({
            status: 'CONNECTED',
            allegroLogin: 'seller_a',
         });
         expect(user('x')).toMatchObject({
            accessToken: access,
            refreshToken: refresh,
         });
      },
   );
});

const refusedWith = (error: string) => () => jsonResponse({ error }, 400);
const tokensOf = (login: string) => () =>
   tokenResponse(freshToken(login), freshToken(login));

describe('whether a check connected an account whose old tokens still work', () => {
   it.each([
      ['its seller approves the code', tokensOf('seller_a'), true],
      ['the code is refused', refusedWith('access_denied'), false],
      ['another seller approves the code', tokensOf('seller_b'), false],
      ['the code still waits', refusedWith('authorization_pending'), false],
   ])('when %s', async (_, answer, approved) => {
      store.getState().setUser(
         pendingUser('x', {
            accessToken: freshToken('seller_a'),
            refreshToken: freshToken('seller_a'),
            allegroLogin: 'seller_a',
         }),
      );
      mockFetch(answer);

      const checked = await checkAuthorization('x');

      expect(checked).toEqual({ account: getAccount('x'), approved });
      expect(checked.account.allegroLogin).toBe('seller_a');
   });

   it('when no code is waiting', async () => {
      store
         .getState()
         .setUser(makeUser('x', { accessToken: freshToken('seller_a') }));

      expect(await checkAuthorization('x')).toEqual({
         account: getAccount('x'),
         approved: false,
      });
   });

   it('when the code was replaced while its seller approved it', async () => {
      store.getState().setUser(pendingUser('x', { allegroLogin: 'seller_a' }));
      mockFetch(() => {
         store.getState().setDeviceCode('x', { value: 'new', used: false });
         return tokensOf('seller_a')();
      });

      expect((await checkAuthorization('x')).approved).toBe(false);
   });
});

describe('getAccounts', () => {
   it('returns no accounts when there are none', () => {
      expect(getAccounts()).toEqual([]);
   });

   it('returns accounts sorted by name', () => {
      store.getState().setUser(makeUser('zeta'));
      store.getState().setUser(makeUser('alpha'));

      expect(getAccounts().map((a) => a.name)).toEqual(['alpha', 'zeta']);
   });

   it('shows a connected account with the date its refresh token expires', () => {
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
            allegroLogin: 'alice_login',
         }),
      );

      const account = getAccount('alice');

      expect(account).toMatchObject({
         status: 'CONNECTED',
         allegroLogin: 'alice_login',
         problem: null,
      });
      expect(new Date(account.connectedUntil!).getTime()).toBeGreaterThan(
         Date.now(),
      );
   });

   it('stays connected while a new code for it is waiting, and shows the code', () => {
      store
         .getState()
         .setUser(pendingUser('alice', { refreshToken: freshToken('alice') }));

      expect(getAccount('alice')).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
         connectedUntil: expect.any(String),
         authorization: { userCode: 'ABC' },
      });
   });

   it.each([
      [
         'tokens expired by date',
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: expiredToken('alice'),
         }),
         'TOKENS_EXPIRED',
      ],
      ['it was never authorized', makeUser('alice'), 'NOT_AUTHORIZED'],
      [
         'its code expired unconfirmed',
         makeUser('alice', {
            deviceCode: {
               value: 'd',
               used: false,
               expiresAt: new Date(Date.now() - 1000).toISOString(),
            },
         }),
         'CODE_EXPIRED',
      ],
      [
         'Allegro rejected it earlier',
         makeUser('alice', { authProblem: 'TOKENS_REVOKED' }),
         'TOKENS_REVOKED',
      ],
   ])('needs reauthorization when %s', (_, stored, problem) => {
      store.getState().setUser(stored);

      expect(getAccount('alice')).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         connectedUntil: null,
         authorization: null,
         problem,
      });
   });

   it('rejects an unknown account with NOT_FOUND', () => {
      expect(() => getAccount('ghost')).toThrow(AppError);
   });
});

describe('problems found while pulling orders show up on the account', () => {
   it('a revoked refresh token makes the account TOKENS_REVOKED', async () => {
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
            allegroLogin: 'alice_login',
         }),
      );
      mockFetch(() => jsonResponse({ error: 'invalid_grant' }, 400));

      await expect(obtain('alice', 'alice_login')).rejects.toBeInstanceOf(
         AllegroError,
      );

      expect(getAccount('alice')).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'TOKENS_REVOKED',
         allegroLogin: 'alice_login',
      });
   });

   it('a device code refused while pulling orders makes the account ACCESS_DENIED', async () => {
      store
         .getState()
         .setUser(pendingUser('alice', { allegroLogin: 'alice' }));
      mockFetch(() => jsonResponse({ error: 'access_denied' }, 400));

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );

      expect(getAccount('alice')).toMatchObject({
         status: 'REAUTHORIZATION_REQUIRED',
         problem: 'ACCESS_DENIED',
      });
   });

   it('a refreshed token clears an old problem and remembers the login', async () => {
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice_login'),
            refreshToken: freshToken('alice_login'),
            authProblem: 'CODE_REJECTED',
         }),
      );
      mockFetch(() =>
         tokenResponse(freshToken('alice_login'), freshToken('alice_login')),
      );

      await obtain('alice', 'alice_login');

      expect(getAccount('alice')).toMatchObject({
         status: 'CONNECTED',
         problem: null,
         allegroLogin: 'alice_login',
      });
   });
});

describe('checkAuthorization while the account changes', () => {
   const newCode = {
      value: 'new',
      used: false,
      userCode: 'NEW',
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
      interval: 5,
   };

   it('answers NOT_FOUND and adds nothing back when the account is disconnected while Allegro answers', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => {
         disconnectAccount('alice');
         return tokenResponse(freshToken('alice'), freshToken('alice'));
      });

      const error = await rejection(checkAuthorization('alice'));

      expect(error.code).toBe('NOT_FOUND');
      expect(user('alice')).toBeUndefined();
   });

   it('keeps a new code when Allegro confirms the old one after reconnecting under the same name', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => {
         disconnectAccount('alice');
         store
            .getState()
            .setUser(pendingUser('alice', { deviceCode: newCode }));
         return tokenResponse(freshToken('alice'), freshToken('alice'));
      });

      const { account } = await checkAuthorization('alice');

      expect(account.status).toBe('AUTHORIZATION_PENDING');
      expect(user('alice')).toMatchObject({
         accessToken: null,
         refreshToken: null,
         deviceCode: { value: 'new', used: false },
      });
   });

   it('does not mark a new code refused when Allegro refuses the old one', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => {
         store.getState().setDeviceCode('alice', newCode);
         return jsonResponse({ error: 'access_denied' }, 400);
      });

      const { account } = await checkAuthorization('alice');

      expect(account).toMatchObject({
         status: 'AUTHORIZATION_PENDING',
         problem: null,
      });
      expect(user('alice')?.deviceCode).toMatchObject({
         value: 'new',
         used: false,
      });
   });
});

// Allegro accepts a device code or refresh token only once: the slower request
// is refused although the faster one just stored working tokens.
const fasterRequestConnects = (name: string, access: string) => {
   saveTokens(name, {
      access_token: access,
      refresh_token: freshToken(name),
   });
   store.getState().markDeviceCodeAsUsed(name);
};

describe('several requests using the same credentials at once', () => {
   it('page check loses to loading orders: the account stays CONNECTED with no problem', async () => {
      store.getState().setUser(pendingUser('alice'));
      mockFetch(() => {
         fasterRequestConnects('alice', freshToken('alice'));
         return jsonResponse({ error: 'Invalid device code' }, 400);
      });

      const { account } = await checkAuthorization('alice');

      expect(account).toMatchObject({ status: 'CONNECTED', problem: null });
      expect(user('alice')?.authProblem).toBeNull();
   });

   it('loading orders loses to the page check: it uses the stored token, no problem', async () => {
      store
         .getState()
         .setUser(pendingUser('alice', { allegroLogin: 'alice' }));
      const access = freshToken('alice');
      mockFetch(() => {
         fasterRequestConnects('alice', access);
         return jsonResponse({ error: 'Invalid device code' }, 400);
      });

      await expect(obtain('alice')).resolves.toBe(access);
      expect(user('alice')?.authProblem).toBeNull();
   });

   it('the page check is refused before loading orders gets the tokens: they are kept', async () => {
      store
         .getState()
         .setUser(pendingUser('alice', { allegroLogin: 'alice' }));
      const access = freshToken('alice');
      const answers: Array<(response: Response) => void> = [];
      mockFetch(
         () =>
            new Promise<Response>((resolve) => {
               answers.push(resolve);
            }),
      );
      const loading = obtain('alice');
      const checking = checkAuthorization('alice');
      await vi.waitFor(() => {
         expect(answers).toHaveLength(2);
      });
      const [answerLoading, answerCheck] = answers;

      answerCheck(jsonResponse({ error: 'Invalid device code' }, 400));
      await checking;
      answerLoading(tokenResponse(access, freshToken('alice')));

      await expect(loading).resolves.toBe(access);
      expect(user('alice')).toMatchObject({
         accessToken: access,
         authProblem: null,
         deviceCode: { used: true },
      });
      expect(getAccount('alice')).toMatchObject({
         status: 'CONNECTED',
         problem: null,
      });
   });

   it('a refresh that loses to another refresh keeps the new tokens', async () => {
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      const access = freshToken('alice');
      mockFetch(() => {
         saveTokens('alice', {
            access_token: access,
            refresh_token: freshToken('alice'),
         });
         return jsonResponse({ error: 'invalid_grant' }, 400);
      });

      await expect(obtain('alice')).resolves.toBe(access);
      expect(user('alice')).toMatchObject({
         accessToken: access,
         authProblem: null,
      });
   });
});

describe('disconnectAccount', () => {
   it('removes the account and only that one', () => {
      store.getState().setUser(makeUser('alice'));
      store.getState().setUser(makeUser('bob'));

      expect(disconnectAccount('alice')).toEqual({ name: 'alice' });
      expect(getAccounts().map((a) => a.name)).toEqual(['bob']);
   });

   it('rejects an unknown account with NOT_FOUND', () => {
      expect(() => disconnectAccount('ghost')).toThrow(
         expect.objectContaining({ code: 'NOT_FOUND' }),
      );
   });
});
