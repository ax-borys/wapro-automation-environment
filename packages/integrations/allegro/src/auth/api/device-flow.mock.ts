import jwt from 'jsonwebtoken';
import { AllegroError } from '../../error';
import type { AllegroApiRefreshTokenResponse } from './request-auth-tokens';

/**
 * Fake Allegro device flow for ALLEGRO_MOCKING_SERVICE_MODE. A new code is confirmed
 * after a few status checks, so the whole connect flow can be clicked through locally.
 */

const CHECKS_BEFORE_CONFIRMATION = 2;
const checks = new Map<string, number>();

const mockToken = (expiresInSeconds: number) =>
   jwt.sign(
      {
         iss: 'https://allegro.pl',
         user_name: 'mock_seller',
         scope: ['allegro:api:orders:read', 'allegro:api:sale:offers:read'],
         allegro_api: true,
         client_id: 'mock-client-id',
         jti: crypto.randomUUID(),
      },
      'mock-secret',
      { expiresIn: expiresInSeconds },
   );

const allegroAnswered = (error: string) =>
   new AllegroError(
      'UNAVAILABLE',
      'Failed to obtain auth tokens.',
      new AllegroError('VALIDATION', error, undefined, {
         originalStatus: 400,
         body: { error },
      }),
   );

export async function requestDeviceCode(_: {
   clientId: string;
   clientSecret: string;
   userAgent: string;
}) {
   const userCode = Math.random().toString(36).slice(2, 10).toUpperCase();

   return {
      user_code: userCode,
      device_code: `mock-device-${crypto.randomUUID()}`,
      expires_in: 600,
      interval: 2,
      verification_uri: 'https://allegro.pl/skojarz-aplikacje',
      verification_uri_complete: `https://allegro.pl/skojarz-aplikacje?code=${userCode}`,
   };
}

export async function requestAuthTokens({
   deviceCode,
   refreshToken,
}: {
   refreshToken?: string;
   clientId: string;
   clientSecret: string;
   deviceCode?: string;
}): Promise<AllegroApiRefreshTokenResponse> {
   if (deviceCode && !refreshToken) {
      const done = checks.get(deviceCode) ?? 0;

      if (done === -1) {
         throw allegroAnswered('Invalid device code');
      }

      if (done < CHECKS_BEFORE_CONFIRMATION) {
         checks.set(deviceCode, done + 1);
         throw allegroAnswered('authorization_pending');
      }

      checks.set(deviceCode, -1); // a device code works only once
   }

   return {
      access_token: mockToken(12 * 60 * 60),
      token_type: 'bearer',
      refresh_token: mockToken(90 * 24 * 60 * 60),
      expires_in: 43_199,
      jti: crypto.randomUUID(),
   };
}
