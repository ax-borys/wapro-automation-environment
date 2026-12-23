import { jsonResponse, mockFetch } from '@wae/test';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { fetchWithValidation, sendWithoutAnswer } from './better-fetch';
import { fetchInTime } from './rate-limit';

const MINUTE = 60_000;
const API = 'https://api.allegro.pl/thing';

const tooMany = () => jsonResponse({ errors: [] }, 429);
const get = (url = API) =>
   fetchWithValidation(v.object({}), v.any(), url, {}, 'Failed.');

describe('the pause after a 429', () => {
   beforeAll(() => {
      vi.useFakeTimers();
   });
   // The last test's block is over.
   beforeEach(() => vi.advanceTimersByTimeAsync(2 * MINUTE));
   afterAll(() => {
      vi.useRealTimers();
   });

   it('waits a minute, then sends the same request again', async () => {
      const answers = [tooMany(), new Response(null, { status: 204 })];
      const { requests } = mockFetch(() => answers.shift()!);
      const sending = sendWithoutAnswer(
         new Request(API, { method: 'PUT', body: 'payload' }),
         'Failed.',
      );

      await vi.advanceTimersByTimeAsync(MINUTE - 1);
      expect(requests).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(1);
      await sending;
      expect(requests.map(({ body }) => body)).toEqual(['payload', 'payload']);
   });

   it('holds back every other request too', async () => {
      const answers = [tooMany()];
      const { requests } = mockFetch(
         () => answers.shift() ?? jsonResponse({}),
      );
      const refused = get();

      await vi.advanceTimersByTimeAsync(1);

      const other = get(`${API}/other`);

      await vi.advanceTimersByTimeAsync(MINUTE / 2);
      expect(requests).toHaveLength(1);

      await vi.advanceTimersByTimeAsync(MINUTE / 2);
      await Promise.all([refused, other]);
      expect(requests).toHaveLength(3);
   });

   it('gives up after the second 429', async () => {
      const { requests } = mockFetch(tooMany);
      const failing = expect(get()).rejects.toMatchObject({
         code: 'UNAVAILABLE',
         cause: { code: 'RATE_LIMITED', details: { originalStatus: 429 } },
      });

      await vi.advanceTimersByTimeAsync(MINUTE);
      await failing;
      expect(requests).toHaveLength(2);
   });

   it('leaves signing in alone', async () => {
      const { requests } = mockFetch(tooMany);

      await expect(
         get('https://allegro.pl/auth/oauth/token'),
      ).rejects.toMatchObject({ cause: { code: 'RATE_LIMITED' } });
      expect(requests).toHaveLength(1);
   });
});

it('gives up on an answer that does not come', async () => {
   const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(AbortSignal.abort(new Error('Too late')));
   const { fetchMock } = mockFetch(() => jsonResponse({}));

   await fetchInTime(new Request(API)).catch(() => undefined);

   expect(timeout).toHaveBeenCalledWith(30_000);
   expect(fetchMock).toHaveBeenCalledWith(expect.any(Request), {
      signal: expect.objectContaining({ aborted: true }),
   });
   timeout.mockRestore();
});
