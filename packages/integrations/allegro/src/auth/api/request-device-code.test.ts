import { describe, expect, it } from 'vitest';
import { requestDeviceCode } from './request-device-code';
import { AllegroError } from '../../error/allegro-error';
import { jsonResponse, mockFetch } from '@wae/test';
import { BASIC_AUTH } from '../../testing';

const params = {
   clientId: 'client-id',
   clientSecret: 'client-secret',
   userAgent: 'wae-test/1.0',
};

// Sample response from the Allegro device flow docs: expires_in and interval come as strings.
const deviceCodeBody = {
   user_code: 'cbt3zdu4g',
   device_code: '645629715',
   expires_in: '3600',
   interval: '5',
   verification_uri: 'https://allegro.pl/skojarz-aplikacje',
   verification_uri_complete:
      'https://allegro.pl/skojarz-aplikacje?code=cbt3zdu4g',
};

describe('requestDeviceCode', () => {
   it('requests a device code and turns expires_in and interval into numbers', async () => {
      const { requests } = mockFetch(() => jsonResponse(deviceCodeBody));

      const result = await requestDeviceCode(params);

      expect(result).toEqual({
         ...deviceCodeBody,
         expires_in: 3600,
         interval: 5,
      });

      const [{ request }] = requests;
      expect(request.method).toBe('POST');
      expect(new URL(request.url).origin + new URL(request.url).pathname).toBe(
         'https://allegro.pl/auth/oauth/device',
      );
      expect(new URL(request.url).searchParams.get('client_id')).toBe(
         'client-id',
      );
      expect(request.headers.get('Authorization')).toBe(BASIC_AUTH);
      expect(request.headers.get('User-Agent')).toBe('wae-test/1.0');
   });

   it('also accepts expires_in and interval as numbers', async () => {
      mockFetch(() =>
         jsonResponse({ ...deviceCodeBody, expires_in: 3600, interval: 5 }),
      );

      await expect(requestDeviceCode(params)).resolves.toMatchObject({
         expires_in: 3600,
         interval: 5,
      });
   });

   it.each([
      ['not a number', 'soon'],
      ['zero', '0'],
   ])('rejects an interval that is %s', async (_, interval) => {
      mockFetch(() => jsonResponse({ ...deviceCodeBody, interval }));

      await expect(requestDeviceCode(params)).rejects.toBeInstanceOf(
         AllegroError,
      );
   });

   it('rejects when Allegro returns an error', async () => {
      mockFetch(() =>
         jsonResponse(
            { error: 'invalid_client', error_description: 'Bad client' },
            401,
         ),
      );

      await expect(requestDeviceCode(params)).rejects.toSatisfy(
         (error: AllegroError) =>
            error instanceof AllegroError &&
            error.message === 'Requesting device-code failed.' &&
            error.cause instanceof AllegroError &&
            error.cause.details?.originalStatus === 401,
      );
   });

   it('rejects when the response misses fields', async () => {
      const { device_code: _, ...withoutDeviceCode } = deviceCodeBody;
      mockFetch(() => jsonResponse(withoutDeviceCode));

      await expect(requestDeviceCode(params)).rejects.toBeInstanceOf(
         AllegroError,
      );
   });
});
