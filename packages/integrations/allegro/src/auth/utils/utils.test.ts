import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { AllegroError } from '../../error';
import { allegroJwt, expiredToken, freshToken } from '../../test/helpers';
import { decodeAllegroToken, isTokenFresh, tokenExpiresAt } from './jwt';
import {
   allegroAnswer,
   deviceCodeProblem,
   isDeviceCodeRejected,
   isRefreshTokenRejected,
} from './allegro-answer';

/** An error shaped like fetchWithValidation's: Allegro's answer nested as the cause. */
const answered = (status: number, body: unknown) =>
   new AllegroError(
      'UNAVAILABLE',
      'Failed to obtain auth tokens.',
      new AllegroError('VALIDATION', 'Allegro refused', undefined, {
         originalStatus: status,
         body,
      }),
   );

describe('Allegro tokens', () => {
   it('reads the login and expiry of an Allegro token', () => {
      const token = allegroJwt('seller', { expiresIn: 60 });

      expect(decodeAllegroToken(token)?.user_name).toBe('seller');
      expect(tokenExpiresAt(token)?.getTime()).toBeGreaterThan(Date.now());
   });

   it.each([
      ['missing', null],
      ['not a JWT', 'not-a-jwt'],
      [
         'a JWT without an expiry',
         jwt.sign({ user_name: 'x' }, 'secret', { noTimestamp: true }),
      ],
      ['a JWT with a malformed user name', allegroJwt('x', { user_name: 42 })],
   ])('treats a token that is %s as no token', (_, token) => {
      expect(decodeAllegroToken(token)).toBeNull();
      expect(tokenExpiresAt(token)).toBeNull();
      expect(isTokenFresh(token)).toBe(false);
   });

   it('accepts a token with only the claims it reads', () => {
      const token = allegroJwt('seller', {
         iss: undefined,
         scope: undefined,
         allegro_api: undefined,
         client_id: undefined,
      });

      expect(isTokenFresh(token)).toBe(true);
      expect(decodeAllegroToken(token)?.user_name).toBe('seller');
   });

   it('tells fresh tokens from expired ones', () => {
      expect(isTokenFresh(freshToken('a'))).toBe(true);
      expect(isTokenFresh(expiredToken('a'))).toBe(false);
   });
});

describe("Allegro's answers", () => {
   it.each([
      ['access_denied', 'ACCESS_DENIED'],
      ['expired_token', 'CODE_EXPIRED'],
      ['Invalid device code', 'CODE_REJECTED'],
   ])('treats a 400 %s as a rejected device code (%s)', (name, problem) => {
      const error = answered(400, { error: name });

      expect(isDeviceCodeRejected(error)).toBe(true);
      expect(deviceCodeProblem(error)).toBe(problem);
   });

   it.each(['authorization_pending', 'slow_down'])(
      'does not treat %s as a rejection',
      (name) => {
         expect(isDeviceCodeRejected(answered(400, { error: name }))).toBe(
            false,
         );
      },
   );

   it.each([
      ['Allegro is down', answered(503, { error: 'unavailable' })],
      ['wrong client credentials', answered(401, { error: 'unauthorized' })],
      ['a network failure', new TypeError('fetch failed')],
      [
         'an error without a nested answer',
         new AllegroError('UNAVAILABLE', 'x'),
      ],
   ])('rejects neither code nor refresh token for %s', (_, error) => {
      expect(isDeviceCodeRejected(error)).toBe(false);
      expect(isRefreshTokenRejected(error)).toBe(false);
   });

   it('ignores a body that is not an OAuth error', () => {
      expect(allegroAnswer(answered(400, 'Bad Request'))).toEqual({
         status: 400,
         errorName: undefined,
      });
      expect(allegroAnswer(answered(400, { error: 42 }))?.errorName).toBe(
         undefined,
      );
   });
});
