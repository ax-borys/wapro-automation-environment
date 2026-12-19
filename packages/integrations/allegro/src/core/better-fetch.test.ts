import { describe, expect, it } from 'vitest';
import * as v from 'valibot';
import { describeAllegroError, fetchWithValidation } from './better-fetch';
import { AllegroError } from '../error/allegro-error';
import { jsonResponse, mockFetch } from '@wae/test';
import { asAllegroError } from '../testing';

const schema = v.object({ id: v.string() });
const errorSchema = v.object({ error: v.string() });
const URL_ = 'https://api.allegro.pl/thing';

const call = () =>
   fetchWithValidation(schema, errorSchema, URL_, {}, 'Failed to get thing.');

async function failure(): Promise<AllegroError> {
   try {
      await call();
   } catch (error) {
      expect(error).toBeInstanceOf(AllegroError);
      return asAllegroError(error);
   }
   throw new Error('Expected the call to fail');
}

const cause = (error: AllegroError) => asAllegroError(error.cause);

describe('fetchWithValidation: success', () => {
   it('returns the validated body', async () => {
      mockFetch(() => jsonResponse({ id: 'a', extra: true }));

      await expect(call()).resolves.toEqual({ id: 'a' });
   });

   it('accepts a Request object and sends it as given', async () => {
      const { requests } = mockFetch(() => jsonResponse({ id: 'a' }));
      const request = new Request(URL_, {
         method: 'POST',
         headers: { 'X-Test': '1' },
         body: 'payload',
      });

      await fetchWithValidation(schema, errorSchema, request, 'msg');

      expect(requests[0].request.method).toBe('POST');
      expect(requests[0].request.headers.get('X-Test')).toBe('1');
      expect(requests[0].body).toBe('payload');
   });
});

describe('fetchWithValidation: Allegro answers with an error status', () => {
   it.each([
      [400, 'VALIDATION'],
      [401, 'UNAUTHORIZED'],
      [403, 'FORBIDDEN'],
      [404, 'NOT_FOUND'],
      [422, 'UNPROCESSABLE'],
      [429, 'RATE_LIMITED'],
      [500, 'INTERNAL'],
      [503, 'UNAVAILABLE'],
   ] as const)(
      'a %i becomes 502 UNAVAILABLE with Allegro status, body and code %s in the cause',
      async (status, code) => {
         mockFetch(() => jsonResponse({ error: 'boom' }, status));

         const error = await failure();

         expect(error.code).toBe('UNAVAILABLE');
         expect(error.status).toBe(502);
         expect(error.message).toBe('Failed to get thing.');
         expect(error.details).toBeUndefined();
         expect(cause(error)).toBeInstanceOf(AllegroError);
         expect(cause(error).code).toBe(code);
         expect(cause(error).details).toEqual({
            originalStatus: status,
            body: { error: 'boom' },
         });
      },
   );

   it('keeps the body as an object, not a JSON string', async () => {
      mockFetch(() =>
         jsonResponse(
            { errors: [{ code: 'NotAuthorized', message: 'Bad token' }] },
            401,
         ),
      );

      const error = await failure();

      expect(cause(error).details?.body).toEqual({
         errors: [{ code: 'NotAuthorized', message: 'Bad token' }],
      });
   });

   it("uses Allegro's error text as the cause message", async () => {
      mockFetch(() => jsonResponse({ error: 'Invalid device code' }, 400));

      expect(cause(await failure()).message).toBe('Invalid device code');
   });

   it('keeps a body that is not JSON as text', async () => {
      mockFetch(
         () => new Response('<html>Bad gateway</html>', { status: 502 }),
      );

      const error = await failure();

      expect(error.code).toBe('UNAVAILABLE');
      expect(cause(error).details).toEqual({
         originalStatus: 502,
         body: '<html>Bad gateway</html>',
         issues: expect.any(Array),
      });
      expect(cause(error).message).toBe('Allegro answered with status 502.');
   });

   it('adds validation issues when the error body has an unexpected shape', async () => {
      mockFetch(() => jsonResponse({ message: 'other' }, 400));

      const error = await failure();

      expect(cause(error).details?.body).toEqual({ message: 'other' });
      expect(cause(error).details?.issues).toBeDefined();
   });

   it('leaves issues out when the error body matches the error schema', async () => {
      mockFetch(() => jsonResponse({ error: 'x' }, 400));

      expect(cause(await failure()).details).not.toHaveProperty('issues');
   });
});

describe('fetchWithValidation: Allegro answers 2xx with unusable data', () => {
   it('a body that does not match the schema becomes 502 with the issues in the cause', async () => {
      mockFetch(() => jsonResponse({ id: 1 }));

      const error = await failure();

      expect(error.code).toBe('UNAVAILABLE');
      expect(cause(error).code).toBe('UNAVAILABLE');
      expect(cause(error).details?.originalStatus).toBe(200);
      expect(cause(error).details?.issues?.[0].path?.[0].key).toBe('id');
   });

   it('a body that is not JSON becomes 502 with the text in the cause', async () => {
      mockFetch(() => new Response('not json', { status: 200 }));

      const error = await failure();

      expect(error.code).toBe('UNAVAILABLE');
      expect(cause(error).details).toEqual({
         originalStatus: 200,
         body: 'not json',
      });
   });
});

describe('fetchWithValidation: Allegro cannot be reached', () => {
   it('a network failure becomes 504 UPSTREAM_TIMEOUT with the network error as cause', async () => {
      const network = new TypeError('fetch failed', {
         cause: new Error('connect ECONNREFUSED'),
      });
      mockFetch(() => {
         throw network;
      });

      const error = await failure();

      expect(error.code).toBe('UPSTREAM_TIMEOUT');
      expect(error.status).toBe(504);
      expect(error.message).toBe('Failed to get thing.');
      expect(error.cause).toBe(network);
      expect(error.format().cause).toEqual({
         name: 'TypeError',
         message: 'fetch failed',
         cause: { name: 'Error', message: 'connect ECONNREFUSED' },
      });
   });

   it('a timeout (aborted request) becomes 504', async () => {
      mockFetch(() => {
         throw new DOMException('The operation timed out.', 'TimeoutError');
      });

      expect((await failure()).code).toBe('UPSTREAM_TIMEOUT');
   });

   it('a body that breaks off while being read becomes 504', async () => {
      mockFetch(
         () =>
            new Response(
               new ReadableStream({
                  start(controller) {
                     controller.error(new Error('socket hang up'));
                  },
               }),
            ),
      );

      expect((await failure()).code).toBe('UPSTREAM_TIMEOUT');
   });
});

describe('describeAllegroError', () => {
   it.each([
      [{ error: 'access_denied' }, 'access_denied'],
      [
         { error: 'invalid_grant', error_description: 'Invalid refresh token' },
         'invalid_grant: Invalid refresh token',
      ],
      [
         { errors: [{ code: 'C', message: 'M', userMessage: 'For people' }] },
         'For people',
      ],
      [{ errors: [{ code: 'C', message: 'M' }] }, 'M'],
      [{ errors: [{ code: 'C' }] }, 'C'],
      [{ errors: [] }, 'Allegro answered with status 400.'],
      ['plain text', 'Allegro answered with status 400.'],
      [null, 'Allegro answered with status 400.'],
   ])('%j → %s', (body, expected) => {
      expect(describeAllegroError(400, body)).toBe(expected);
   });
});
