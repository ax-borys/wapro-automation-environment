import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { obtainAccessToken } from '../index';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import { formBody, jsonResponse, mockFetch } from '@wae/test';
import {
   BASIC_AUTH,
   expiredToken,
   freshToken,
   makeUser,
   tokenResponse,
   asAllegroError,
} from '../../testing';

const user = (name: string) => store.getState().getUserByName(name)!;

const obtain = (name: string, allegroLogin = name) =>
   obtainAccessToken({ name, allegroLogin });

async function catchError(promise: Promise<unknown>): Promise<AllegroError> {
   try {
      await promise;
   } catch (error) {
      expect(error).toBeInstanceOf(AllegroError);
      return asAllegroError(error);
   }
   throw new Error('Expected the promise to reject');
}

describe('obtainAccessToken: single user', () => {
   it('rejects with INVALID_REFERENCE for an unknown user without calling Allegro', async () => {
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      const error = await catchError(obtain('ghost'));

      expect(error.code).toBe('INVALID_REFERENCE');
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('returns a fresh stored access token without calling Allegro', async () => {
      const access = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: access,
            refreshToken: freshToken('alice'),
         }),
      );
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtain('alice')).resolves.toBe(access);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it.each([
      ['expired', () => expiredToken('alice')],
      ['missing', () => null],
      ['not a JWT', () => 'not-a-jwt'],
      [
         'a JWT without an expiry',
         () =>
            jwt.sign({ user_name: 'alice' }, 'secret', { noTimestamp: true }),
      ],
   ])('refreshes when the access token is %s', async (_, accessToken) => {
      const oldRefresh = freshToken('alice');
      const newAccess = freshToken('alice');
      const newRefresh = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: accessToken(),
            refreshToken: oldRefresh,
         }),
      );
      const { requests } = mockFetch(() =>
         tokenResponse(newAccess, newRefresh),
      );

      await expect(obtain('alice')).resolves.toBe(newAccess);

      expect(requests).toHaveLength(1);
      expect(requests[0].request.headers.get('Authorization')).toBe(BASIC_AUTH);
      expect(formBody(requests[0].body)).toEqual({
         grant_type: 'refresh_token',
         refresh_token: oldRefresh,
      });
      // Allegro refresh tokens are single use, so the rotated one must be stored.
      expect(user('alice')).toMatchObject({
         accessToken: newAccess,
         refreshToken: newRefresh,
      });
   });

   it('uses the newly stored token on the next call instead of refreshing again', async () => {
      const newAccess = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      const { fetchMock } = mockFetch(() =>
         tokenResponse(newAccess, freshToken('alice')),
      );

      await obtain('alice');
      await expect(obtain('alice')).resolves.toBe(newAccess);

      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   it('exchanges an unused device code when there is no valid refresh token, then marks it used', async () => {
      const newAccess = freshToken('alice');
      const newRefresh = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: expiredToken('alice'),
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      const { requests } = mockFetch(() =>
         tokenResponse(newAccess, newRefresh),
      );

      await expect(obtain('alice')).resolves.toBe(newAccess);

      expect(formBody(requests[0].body)).toEqual({
         grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
         device_code: 'device-a',
      });
      expect(user('alice')).toMatchObject({
         accessToken: newAccess,
         refreshToken: newRefresh,
         deviceCode: { value: 'device-a', used: true },
      });
   });

   it('uses the device code for an account whose tokens were cleared', async () => {
      const newAccess = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      mockFetch(() => tokenResponse(newAccess, freshToken('alice')));

      await expect(obtain('alice')).resolves.toBe(newAccess);
      expect(user('alice').deviceCode?.used).toBe(true);
   });

   it('prefers a valid refresh token over an unused device code', async () => {
      const refresh = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            refreshToken: refresh,
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      const { requests } = mockFetch(() =>
         tokenResponse(freshToken('alice'), freshToken('alice')),
      );

      await obtain('alice');

      expect(formBody(requests[0].body).grant_type).toBe('refresh_token');
      expect(user('alice').deviceCode?.used).toBe(false);
   });

   it.each([
      ['the device code is already used', { value: 'device-a', used: true }],
      ['there is no device code', null],
   ])(
      'rejects with BAD_DEVICE_CODE when tokens are expired and %s',
      async (_, deviceCode) => {
         store.getState().setUser(
            makeUser('alice', {
               accessToken: expiredToken('alice'),
               refreshToken: expiredToken('alice'),
               deviceCode,
            }),
         );
         const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

         const error = await catchError(obtain('alice'));

         expect(error.code).toBe('UNPROCESSABLE');
         expect(error.details?.reason).toBe('BAD_DEVICE_CODE');
         expect(fetchMock).not.toHaveBeenCalled();
      },
   );

   it.each([
      [
         'Allegro is down (503)',
         () => jsonResponse({ error: 'unavailable' }, 503),
      ],
      [
         'the client credentials are wrong (401)',
         () => jsonResponse({ error: 'unauthorized' }, 401),
      ],
      [
         'the network fails',
         () => {
            throw new TypeError('fetch failed');
         },
      ],
   ])(
      'keeps the stored tokens when the refresh fails because %s',
      async (_, answer) => {
         const oldAccess = expiredToken('alice');
         const oldRefresh = freshToken('alice');
         store.getState().setUser(
            makeUser('alice', {
               accessToken: oldAccess,
               refreshToken: oldRefresh,
            }),
         );
         mockFetch(answer);

         const error = await catchError(obtain('alice'));

         expect(error.details?.reason).toBeUndefined();
         expect(user('alice')).toMatchObject({
            accessToken: oldAccess,
            refreshToken: oldRefresh,
         });
      },
   );

   // Revoked by the seller (app link removed, password changed, logged out everywhere):
   // the token has not expired by date, but Allegro will never accept it again.
   it('clears revoked tokens and rejects with BAD_DEVICE_CODE when there is no new device code', async () => {
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
            deviceCode: { value: 'old', used: true },
         }),
      );
      const body = {
         error: 'invalid_grant',
         error_description: 'Invalid refresh token',
      };
      const { fetchMock } = mockFetch(() => jsonResponse(body, 400));

      const error = await catchError(obtain('alice'));

      expect(error.code).toBe('UNPROCESSABLE');
      expect(error.details?.reason).toBe('BAD_DEVICE_CODE');
      expect(error.message).toContain('refresh token of alice');
      expect(
         asAllegroError(asAllegroError(error.cause).cause).details,
      ).toMatchObject({ originalStatus: 400, body });
      expect(user('alice')).toMatchObject({
         accessToken: null,
         refreshToken: null,
      });

      // The revoked token is not sent to Allegro again.
      const again = await catchError(obtain('alice'));
      expect(again.details?.reason).toBe('BAD_DEVICE_CODE');
      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   it('falls back to a new device code when the refresh token is revoked', async () => {
      const refresh = freshToken('alice');
      const newAccess = freshToken('alice');
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: refresh,
            deviceCode: { value: 'new-code', used: false },
         }),
      );
      const { requests } = mockFetch(async (request) =>
         formBody(await request.text()).grant_type === 'refresh_token'
            ? jsonResponse({ error: 'invalid_grant' }, 400)
            : tokenResponse(newAccess, freshToken('alice')),
      );

      await expect(obtain('alice')).resolves.toBe(newAccess);

      expect(requests.map(({ body }) => formBody(body).grant_type)).toEqual([
         'refresh_token',
         'urn:ietf:params:oauth:grant-type:device_code',
      ]);
      expect(user('alice')).toMatchObject({
         accessToken: newAccess,
         deviceCode: { value: 'new-code', used: true },
      });
   });

   it("clears only the revoked user's tokens", async () => {
      const bob = makeUser('bob', {
         accessToken: expiredToken('bob'),
         refreshToken: freshToken('bob'),
      });
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: freshToken('alice'),
         }),
      );
      store.getState().setUser(bob);
      mockFetch(() => jsonResponse({ error: 'invalid_grant' }, 400));

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );

      expect(user('bob')).toEqual(bob);
   });

   // The seller has not confirmed the code on allegro.pl/skojarz-aplikacje yet. The code is
   // still valid, so it must stay unused and the next call must be able to try again.
   it('leaves the device code unused while authorization is pending, so it can be retried', async () => {
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      const newAccess = freshToken('alice');
      let confirmed = false;
      mockFetch(() =>
         confirmed
            ? tokenResponse(newAccess, freshToken('alice'))
            : jsonResponse({ error: 'authorization_pending' }, 400),
      );

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(user('alice')).toMatchObject({
         accessToken: null,
         deviceCode: { used: false },
      });

      confirmed = true;

      await expect(obtain('alice')).resolves.toBe(newAccess);
      expect(user('alice').deviceCode?.used).toBe(true);
   });

   it('leaves the device code unused when Allegro asks to slow down', async () => {
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      mockFetch(() => jsonResponse({ error: 'slow_down' }, 400));

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(user('alice').deviceCode?.used).toBe(false);
   });

   it.each([
      ['the seller refused', { error: 'access_denied' }],
      ['the code is wrong or already used', { error: 'Invalid device code' }],
      ['the code expired', { error: 'expired_token' }],
      ['Allegro gives no error name', {}],
   ])(
      'marks the device code used and rejects with BAD_DEVICE_CODE when %s',
      async (_, body) => {
         store.getState().setUser(
            makeUser('alice', {
               allegroLogin: 'alice',
               deviceCode: { value: 'device-a', used: false },
            }),
         );
         const { fetchMock } = mockFetch(() => jsonResponse(body, 400));

         const error = await catchError(obtain('alice'));

         expect(error.code).toBe('UNPROCESSABLE');
         expect(error.status).toBe(422);
         expect(error.details?.reason).toBe('BAD_DEVICE_CODE');
         // Allegro's answer stays reachable through the cause chain.
         expect(asAllegroError(error.cause).code).toBe('UNAVAILABLE');
         expect(
            asAllegroError(asAllegroError(error.cause).cause).details,
         ).toMatchObject({ originalStatus: 400, body });
         expect(user('alice')).toMatchObject({
            accessToken: null,
            deviceCode: { value: 'device-a', used: true },
         });

         // The dead code is not sent to Allegro again.
         const again = await catchError(obtain('alice'));
         expect(again.details?.reason).toBe('BAD_DEVICE_CODE');
         expect(fetchMock).toHaveBeenCalledTimes(1);
      },
   );

   it.each([
      [
         'Allegro is down (503)',
         () => jsonResponse({ error: 'unavailable' }, 503),
      ],
      [
         'the client credentials are wrong (401)',
         () => jsonResponse({ error: 'unauthorized' }, 401),
      ],
      [
         'the network fails',
         () => {
            throw new TypeError('fetch failed');
         },
      ],
   ])('keeps the device code unused when %s', async (_, answer) => {
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      mockFetch(answer);

      const error = await catchError(obtain('alice'));

      expect(error.details?.reason).toBeUndefined();
      expect(user('alice').deviceCode?.used).toBe(false);
   });

   it("marks only the rejected user's device code as used", async () => {
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      store
         .getState()
         .setUser(
            makeUser('bob', {
               allegroLogin: 'bob',
               deviceCode: { value: 'device-b', used: false },
            }),
         );
      mockFetch(() => jsonResponse({ error: 'Invalid device code' }, 400));

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );

      expect(user('alice').deviceCode?.used).toBe(true);
      expect(user('bob').deviceCode?.used).toBe(false);
   });
});

const approvedByB = () =>
   tokenResponse(freshToken('seller_b'), freshToken('seller_b'));

describe('obtainAccessToken: a code another seller approved', () => {
   const code = { value: 'device-x', used: false };

   it('fails like a rejected code and keeps the account as it was', async () => {
      const account = makeUser('x', {
         accessToken: expiredToken('seller_a'),
         refreshToken: expiredToken('seller_a'),
         allegroLogin: 'seller_a',
         deviceCode: code,
      });
      store.getState().setUser(account);
      const { fetchMock } = mockFetch(approvedByB);

      const error = await catchError(obtain('x', 'seller_a'));

      expect(error.code).toBe('UNPROCESSABLE');
      expect(error.details?.reason).toBe('BAD_DEVICE_CODE');
      expect(user('x')).toEqual({
         ...account,
         deviceCode: { ...code, used: true },
         authProblem: 'OTHER_SELLER',
      });

      await catchError(obtain('x', 'seller_a'));
      expect(fetchMock).toHaveBeenCalledTimes(1);
   });

   // Revoked tokens are cleared, and an old account has its seller only there.
   it('is refused too when the tokens that say the seller were just revoked', async () => {
      store.getState().setUser(
         makeUser('x', {
            refreshToken: freshToken('seller_a'),
            deviceCode: code,
         }),
      );
      mockFetch(async (request) =>
         formBody(await request.text()).grant_type === 'refresh_token'
            ? jsonResponse({ error: 'invalid_grant' }, 400)
            : approvedByB(),
      );

      await catchError(obtain('x', 'seller_a'));

      expect(user('x')).toMatchObject({
         accessToken: null,
         refreshToken: null,
         allegroLogin: 'seller_a',
         authProblem: 'OTHER_SELLER',
      });
   });

   it('gives no token when the account is removed meanwhile', async () => {
      store
         .getState()
         .setUser(makeUser('x', { allegroLogin: 'seller_a', deviceCode: code }));
      mockFetch(() => {
         store.getState().removeUser('x');
         return approvedByB();
      });

      await catchError(obtain('x', 'seller_a'));

      expect(store.getState().getUserByName('x')).toBeUndefined();
   });

   it('leaves a newer code waiting', async () => {
      const newer = { value: 'device-new', used: false };
      store
         .getState()
         .setUser(makeUser('x', { allegroLogin: 'seller_a', deviceCode: code }));
      mockFetch(() => {
         store.getState().setDeviceCode('x', newer);
         return approvedByB();
      });

      await catchError(obtain('x', 'seller_a'));

      expect(user('x').deviceCode).toEqual(newer);
      expect(user('x').authProblem ?? null).toBeNull();
   });

   it('stays the problem when a second request sends the code too late', async () => {
      store
         .getState()
         .setUser(makeUser('x', { allegroLogin: 'seller_a', deviceCode: code }));
      let sent = 0;
      mockFetch(() => {
         sent += 1;
         return sent === 1
            ? approvedByB()
            : jsonResponse({ error: 'Invalid device code' }, 400);
      });

      await Promise.all([
         catchError(obtain('x', 'seller_a')),
         catchError(obtain('x', 'seller_a')),
      ]);

      expect(sent).toBe(2);
      expect(user('x').authProblem).toBe('OTHER_SELLER');
   });
});

it('obtainAccessToken: leaves a new code waiting when the seller approved the old one', async () => {
   const account = makeUser('x', {
      allegroLogin: 'seller_a',
      deviceCode: { value: 'device-old', used: false },
   });
   const newer = { value: 'device-new', used: false };
   store.getState().setUser(account);
   mockFetch(() => {
      store.getState().setDeviceCode('x', newer);
      return tokenResponse(freshToken('seller_a'), freshToken('seller_a'));
   });

   const error = await catchError(obtain('x', 'seller_a'));

   expect(error.code).toBe('UNPROCESSABLE');
   expect(user('x')).toEqual({ ...account, deviceCode: newer });
});

describe('obtainAccessToken: multiple users', () => {
   it('returns each user their own token', async () => {
      const aliceAccess = freshToken('alice');
      const bobAccess = freshToken('bob');
      store.getState().setUser(makeUser('alice', { accessToken: aliceAccess }));
      store.getState().setUser(makeUser('bob', { accessToken: bobAccess }));
      mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtain('alice')).resolves.toBe(aliceAccess);
      await expect(obtain('bob')).resolves.toBe(bobAccess);
   });

   it("refreshes one user with their own refresh token and leaves the other user's tokens alone", async () => {
      const aliceRefresh = freshToken('alice');
      const bob = makeUser('bob', {
         accessToken: freshToken('bob'),
         refreshToken: freshToken('bob'),
      });
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: aliceRefresh,
         }),
      );
      store.getState().setUser(bob);
      const newAliceAccess = freshToken('alice');
      const { requests } = mockFetch(() =>
         tokenResponse(newAliceAccess, freshToken('alice')),
      );

      await expect(obtain('alice')).resolves.toBe(newAliceAccess);
      await expect(obtain('bob')).resolves.toBe(bob.accessToken);

      expect(requests).toHaveLength(1);
      expect(formBody(requests[0].body).refresh_token).toBe(aliceRefresh);
      expect(user('bob')).toEqual(bob);
   });

   it('refreshes two expired users with their own refresh tokens and stores each result separately', async () => {
      const refreshes = {
         alice: freshToken('alice'),
         bob: freshToken('bob'),
      };
      const issued = {
         alice: freshToken('alice'),
         bob: freshToken('bob'),
      };
      store.getState().setUser(
         makeUser('alice', {
            accessToken: expiredToken('alice'),
            refreshToken: refreshes.alice,
         }),
      );
      store.getState().setUser(
         makeUser('bob', {
            accessToken: expiredToken('bob'),
            refreshToken: refreshes.bob,
         }),
      );
      mockFetch(async (request) => {
         const sent = formBody(await request.text()).refresh_token;
         const owner = sent === refreshes.alice ? 'alice' : 'bob';
         return tokenResponse(issued[owner], `rotated-${owner}`);
      });

      const [alice, bob] = await Promise.all([
         obtain('alice'),
         obtain('bob'),
      ]);

      expect(alice).toBe(issued.alice);
      expect(bob).toBe(issued.bob);
      expect(user('alice').refreshToken).toBe('rotated-alice');
      expect(user('bob').refreshToken).toBe('rotated-bob');
   });

   it("marks only the authenticated user's device code as used", async () => {
      store.getState().setUser(
         makeUser('alice', {
            allegroLogin: 'alice',
            deviceCode: { value: 'device-a', used: false },
         }),
      );
      store
         .getState()
         .setUser(
            makeUser('bob', {
               allegroLogin: 'bob',
               deviceCode: { value: 'device-b', used: false },
            }),
         );
      const { requests } = mockFetch(() =>
         tokenResponse(freshToken('alice'), freshToken('alice')),
      );

      await obtain('alice');

      expect(formBody(requests[0].body).device_code).toBe('device-a');
      expect(user('alice').deviceCode?.used).toBe(true);
      expect(user('bob')).toMatchObject({
         accessToken: null,
         deviceCode: { used: false },
      });
   });

   it("one user's failure does not affect another user", async () => {
      const bobAccess = freshToken('bob');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               allegroLogin: 'alice',
               deviceCode: { value: 'd', used: true },
            }),
         );
      store.getState().setUser(makeUser('bob', { accessToken: bobAccess }));
      mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtain('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      await expect(obtain('bob')).resolves.toBe(bobAccess);
   });
});
