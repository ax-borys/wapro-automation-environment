import { describe, expect, it } from 'vitest';
import { requestAuthTokens, requestDeviceCode } from './device-flow.mock';
import {
   isAuthorizationPending,
   isDeviceCodeRejected,
} from '../utils/allegro-answer';
import { decodeAllegroToken } from '../utils/jwt';

const credentials = { clientId: 'c', clientSecret: 's' };

describe('mock device flow', () => {
   it('gives a code that is confirmed after two checks and then works only once', async () => {
      const code = await requestDeviceCode({ ...credentials, userAgent: 'ua' });

      expect(code).toMatchObject({
         user_code: expect.any(String),
         expires_in: 600,
         interval: 2,
         verification_uri: 'https://allegro.pl/skojarz-aplikacje',
      });

      const check = () =>
         requestAuthTokens({ ...credentials, deviceCode: code.device_code });

      for (let i = 0; i < 2; i++) {
         const error = await check().catch((e: unknown) => e);
         expect(isAuthorizationPending(error)).toBe(true);
      }

      const tokens = await check();
      expect(decodeAllegroToken(tokens.access_token)?.user_name).toBe(
         'mock_seller',
      );
      expect(decodeAllegroToken(tokens.refresh_token)).not.toBeNull();

      expect(isDeviceCodeRejected(await check().catch((e: unknown) => e))).toBe(
         true,
      );
   });

   it('refreshes tokens', async () => {
      const tokens = await requestAuthTokens({
         ...credentials,
         refreshToken: 'r',
      });

      expect(decodeAllegroToken(tokens.access_token)).not.toBeNull();
   });
});
