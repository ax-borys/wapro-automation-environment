import { describe, expect, it } from 'vitest';
import { obtainAccessToken } from '../index';
import { store } from '../../store/store';
import { AllegroError } from '../../error/allegro-error';
import {
   allegroJwt,
   BASIC_AUTH,
   expiredToken,
   formBody,
   freshToken,
   jsonResponse,
   makeUser,
   mockFetch,
   tokenResponse,
} from '../../test/helpers';

const user = (name: string) => store.getState().getUserByName(name)!;

async function catchError(promise: Promise<unknown>): Promise<AllegroError> {
   try {
      await promise;
   } catch (error) {
      expect(error).toBeInstanceOf(AllegroError);
      return error as AllegroError;
   }
   throw new Error('Expected the promise to reject');
}

describe('obtainAccessToken: single user', () => {
   it('rejects with INVALID_REFERENCE for an unknown user without calling Allegro', async () => {
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      const error = await catchError(obtainAccessToken('ghost'));

      expect(error.code).toBe('INVALID_REFERENCE');
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('returns a fresh stored access token without calling Allegro', async () => {
      const access = freshToken('alice');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               accessToken: access,
               refreshToken: freshToken('alice'),
            }),
         );
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtainAccessToken('alice')).resolves.toBe(access);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it.each([
      ['expired', () => expiredToken('alice')],
      ['missing', () => null],
      ['not a JWT', () => 'not-a-jwt'],
      [
         'a JWT without Allegro claims',
         () => allegroJwt('alice', { allegro_api: 'yes' }),
      ],
   ])('refreshes when the access token is %s', async (_, accessToken) => {
      const oldRefresh = freshToken('alice');
      const newAccess = freshToken('alice');
      const newRefresh = freshToken('alice');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               accessToken: accessToken(),
               refreshToken: oldRefresh,
            }),
         );
      const { requests } = mockFetch(() =>
         tokenResponse(newAccess, newRefresh),
      );

      await expect(obtainAccessToken('alice')).resolves.toBe(newAccess);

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
      store
         .getState()
         .setUser(
            makeUser('alice', {
               accessToken: expiredToken('alice'),
               refreshToken: freshToken('alice'),
            }),
         );
      const { fetchMock } = mockFetch(() =>
         tokenResponse(newAccess, freshToken('alice')),
      );

      await obtainAccessToken('alice');
      await expect(obtainAccessToken('alice')).resolves.toBe(newAccess);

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

      await expect(obtainAccessToken('alice')).resolves.toBe(newAccess);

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

   it('uses the device code for a brand-new user with no tokens', async () => {
      const newAccess = freshToken('alice');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               deviceCode: { value: 'device-a', used: false },
            }),
         );
      mockFetch(() => tokenResponse(newAccess, freshToken('alice')));

      await expect(obtainAccessToken('alice')).resolves.toBe(newAccess);
      expect(user('alice').deviceCode?.used).toBe(true);
   });

   it('prefers a valid refresh token over an unused device code', async () => {
      const refresh = freshToken('alice');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               refreshToken: refresh,
               deviceCode: { value: 'device-a', used: false },
            }),
         );
      const { requests } = mockFetch(() =>
         tokenResponse(freshToken('alice'), freshToken('alice')),
      );

      await obtainAccessToken('alice');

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

         const error = await catchError(obtainAccessToken('alice'));

         expect(error.code).toBe('UNPROCESSABLE');
         expect(error.details?.reason).toBe('BAD_DEVICE_CODE');
         expect(fetchMock).not.toHaveBeenCalled();
      },
   );

   it('keeps the stored tokens when the refresh request fails', async () => {
      const oldAccess = expiredToken('alice');
      const oldRefresh = freshToken('alice');
      store
         .getState()
         .setUser(
            makeUser('alice', {
               accessToken: oldAccess,
               refreshToken: oldRefresh,
            }),
         );
      mockFetch(() => jsonResponse({ error: 'invalid_grant' }, 400));

      await expect(obtainAccessToken('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(user('alice')).toMatchObject({
         accessToken: oldAccess,
         refreshToken: oldRefresh,
      });
   });

   // The seller has not confirmed the code on allegro.pl/skojarz-aplikacje yet. The code is
   // still valid, so it must stay unused and the next call must be able to try again.
   it('leaves the device code unused while authorization is pending, so it can be retried', async () => {
      store
         .getState()
         .setUser(
            makeUser('alice', {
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

      await expect(obtainAccessToken('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      expect(user('alice')).toMatchObject({
         accessToken: null,
         deviceCode: { used: false },
      });

      confirmed = true;

      await expect(obtainAccessToken('alice')).resolves.toBe(newAccess);
      expect(user('alice').deviceCode?.used).toBe(true);
   });
});

describe('obtainAccessToken: multiple users', () => {
   it('returns each user their own token', async () => {
      const aliceAccess = freshToken('alice');
      const bobAccess = freshToken('bob');
      store.getState().setUser(makeUser('alice', { accessToken: aliceAccess }));
      store.getState().setUser(makeUser('bob', { accessToken: bobAccess }));
      mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtainAccessToken('alice')).resolves.toBe(aliceAccess);
      await expect(obtainAccessToken('bob')).resolves.toBe(bobAccess);
   });

   it("refreshes one user with their own refresh token and leaves the other user's tokens alone", async () => {
      const aliceRefresh = freshToken('alice');
      const bob = makeUser('bob', {
         accessToken: freshToken('bob'),
         refreshToken: freshToken('bob'),
      });
      store
         .getState()
         .setUser(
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

      await expect(obtainAccessToken('alice')).resolves.toBe(newAliceAccess);
      await expect(obtainAccessToken('bob')).resolves.toBe(bob.accessToken);

      expect(requests).toHaveLength(1);
      expect(formBody(requests[0].body).refresh_token).toBe(aliceRefresh);
      expect(user('bob')).toEqual(bob);
   });

   it('refreshes two expired users with their own refresh tokens and stores each result separately', async () => {
      const refreshes: Record<string, string> = {
         alice: freshToken('alice'),
         bob: freshToken('bob'),
      };
      const issued: Record<string, string> = {
         alice: freshToken('alice'),
         bob: freshToken('bob'),
      };
      store
         .getState()
         .setUser(
            makeUser('alice', {
               accessToken: expiredToken('alice'),
               refreshToken: refreshes.alice,
            }),
         );
      store
         .getState()
         .setUser(
            makeUser('bob', {
               accessToken: expiredToken('bob'),
               refreshToken: refreshes.bob,
            }),
         );
      mockFetch(async (request) => {
         const sent = formBody(await request.text()).refresh_token;
         const owner = Object.keys(refreshes).find(
            (name) => refreshes[name] === sent,
         )!;
         return tokenResponse(issued[owner], `rotated-${owner}`);
      });

      const [alice, bob] = await Promise.all([
         obtainAccessToken('alice'),
         obtainAccessToken('bob'),
      ]);

      expect(alice).toBe(issued.alice);
      expect(bob).toBe(issued.bob);
      expect(user('alice').refreshToken).toBe('rotated-alice');
      expect(user('bob').refreshToken).toBe('rotated-bob');
   });

   it("marks only the authenticated user's device code as used", async () => {
      store
         .getState()
         .setUser(
            makeUser('alice', {
               deviceCode: { value: 'device-a', used: false },
            }),
         );
      store
         .getState()
         .setUser(
            makeUser('bob', { deviceCode: { value: 'device-b', used: false } }),
         );
      const { requests } = mockFetch(() =>
         tokenResponse(freshToken('alice'), freshToken('alice')),
      );

      await obtainAccessToken('alice');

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
            makeUser('alice', { deviceCode: { value: 'd', used: true } }),
         );
      store.getState().setUser(makeUser('bob', { accessToken: bobAccess }));
      mockFetch(() => tokenResponse('a', 'r'));

      await expect(obtainAccessToken('alice')).rejects.toBeInstanceOf(
         AllegroError,
      );
      await expect(obtainAccessToken('bob')).resolves.toBe(bobAccess);
   });
});
