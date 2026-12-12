import { describe, expect, it } from 'vitest';
import { requestAuthTokens } from './request-auth-tokens';
import { AllegroError } from '../../error/allegro-error';
import {
   BASIC_AUTH,
   formBody,
   jsonResponse,
   mockFetch,
   tokenResponse,
} from '../../test/helpers';

const credentials = { clientId: 'client-id', clientSecret: 'client-secret' };

async function catchError(promise: Promise<unknown>): Promise<AllegroError> {
   try {
      await promise;
   } catch (error) {
      expect(error).toBeInstanceOf(AllegroError);
      return error as AllegroError;
   }
   throw new Error('Expected the promise to reject');
}

describe('requestAuthTokens', () => {
   it('exchanges a refresh token for new tokens', async () => {
      const { requests } = mockFetch(() =>
         tokenResponse('new-access', 'new-refresh'),
      );

      const result = await requestAuthTokens({
         ...credentials,
         refreshToken: 'old-refresh',
      });

      expect(result).toMatchObject({
         access_token: 'new-access',
         refresh_token: 'new-refresh',
      });
      expect(requests).toHaveLength(1);

      const [{ request, body }] = requests;
      expect(request.method).toBe('POST');
      expect(request.url).toBe('https://allegro.pl/auth/oauth/token');
      expect(request.headers.get('Authorization')).toBe(BASIC_AUTH);
      expect(request.headers.get('Content-Type')).toBe(
         'application/x-www-form-urlencoded',
      );
      expect(formBody(body)).toEqual({
         grant_type: 'refresh_token',
         refresh_token: 'old-refresh',
      });
   });

   it('exchanges a device code for tokens', async () => {
      const { requests } = mockFetch(() =>
         tokenResponse('new-access', 'new-refresh'),
      );

      await requestAuthTokens({ ...credentials, deviceCode: 'device-123' });

      expect(formBody(requests[0].body)).toEqual({
         grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
         device_code: 'device-123',
      });
   });

   it('prefers the refresh token when both are given', async () => {
      const { requests } = mockFetch(() => tokenResponse('a', 'r'));

      await requestAuthTokens({
         ...credentials,
         refreshToken: 'refresh',
         deviceCode: 'device',
      });

      expect(formBody(requests[0].body)).toEqual({
         grant_type: 'refresh_token',
         refresh_token: 'refresh',
      });
   });

   it('rejects with VALIDATION and sends nothing when neither is given', async () => {
      const { fetchMock } = mockFetch(() => tokenResponse('a', 'r'));

      const error = await catchError(requestAuthTokens(credentials));

      expect(error.code).toBe('VALIDATION');
      expect(fetchMock).not.toHaveBeenCalled();
   });

   // Device flow errors from https://developer.allegro.pl/tutorials/uwierzytelnianie-i-autoryzacja-zlq9e75GdIR
   it.each([
      'authorization_pending',
      'slow_down',
      'access_denied',
      'Invalid device code',
   ])('rejects when Allegro answers 400 "%s"', async (allegroError) => {
      mockFetch(() => jsonResponse({ error: allegroError }, 400));

      const error = await catchError(
         requestAuthTokens({ ...credentials, deviceCode: 'device' }),
      );

      expect(error.code).toBe('UNAVAILABLE');
      expect(error.message).toBe('Failed to obtain auth tokens.');
      expect((error.cause as AllegroError).code).toBe('VALIDATION');
      expect(error.details?.originalStatus).toBe(400);
      expect(error.details?.raw).toContain(allegroError);
   });

   it('rejects when the refresh token is invalid or revoked', async () => {
      mockFetch(() =>
         jsonResponse(
            {
               error: 'invalid_grant',
               error_description: 'Invalid refresh token',
            },
            400,
         ),
      );

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'revoked' }),
      );

      expect(error.details?.originalStatus).toBe(400);
      expect(error.details?.raw).toContain('invalid_grant');
   });

   it('rejects when the client credentials are wrong (401)', async () => {
      mockFetch(() =>
         jsonResponse(
            { error: 'unauthorized', error_description: 'Bad credentials' },
            401,
         ),
      );

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'r' }),
      );

      expect(error.details?.originalStatus).toBe(401);
   });

   it('rejects when an error body has an unexpected shape', async () => {
      mockFetch(() => jsonResponse({ message: 'something else' }, 400));

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'r' }),
      );

      expect(error.details?.originalStatus).toBe(400);
      expect(error.details?.issues).toBeDefined();
   });

   it('rejects when an error body is not JSON', async () => {
      mockFetch(
         () => new Response('<html>Bad gateway</html>', { status: 502 }),
      );

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'r' }),
      );

      expect(error.details?.originalStatus).toBe(502);
   });

   it('rejects when a 200 body does not match the token schema', async () => {
      mockFetch(() => jsonResponse({ access_token: 'only-access' }));

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'r' }),
      );

      expect(error.code).toBe('UNAVAILABLE');
      expect(error.details?.originalStatus).toBe(200);
      expect(error.details?.issues).toBeDefined();
   });

   it('rejects with UNAVAILABLE on a network failure', async () => {
      mockFetch(() => {
         throw new TypeError('fetch failed');
      });

      const error = await catchError(
         requestAuthTokens({ ...credentials, refreshToken: 'r' }),
      );

      expect(error.code).toBe('UNAVAILABLE');
      expect(error.details?.originalStatus).toBe(0);
   });
});
