import type { FulfillmentPush } from '@wae/contract';
import { jsonResponse } from '@wae/test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAllegroAdapter } from '../../adapter';
import { REQUESTS_AT_ONCE } from '../../core';
import { AllegroError } from '../../error';
import { store } from '../../store/store';
import type { FakeAccount } from '../../testing';
import { fakeAllegro, freshToken, makeUser, rawOrder } from '../../testing';

const MINUTE = 60_000;
const adapter = createAllegroAdapter('alice', 'alice');

function setUp(overrides: Partial<FakeAccount> = {}) {
   const token = freshToken('alice');
   store.getState().setUser(makeUser('alice', { accessToken: token }));

   return fakeAllegro({
      alice: { token, orders: [], offers: ['offer-1'], ...overrides },
   });
}

const order = (
   externalId: string,
   status: FulfillmentPush['status'] = 'READY',
): FulfillmentPush => ({
   externalId,
   status,
   newTrackingNumbers: [],
   invalidTrackingNumbers: [],
   validTrackingNumbers: [],
});

const push = (...orders: Array<FulfillmentPush>) =>
   adapter.pushFulfillment({ orders });

const refusal = (status: number) =>
   jsonResponse({ errors: [{ message: 'No.' }] }, status);

/** Long ago, each on its own day: the block outlives a test. */
const startClock = (day: number) =>
   vi.useFakeTimers({ now: Date.UTC(2020, 0, day) });

afterEach(() => {
   vi.useRealTimers();
});

describe('pushFulfillment()', () => {
   it("sends each order's status in Allegro's words", async () => {
      const api = setUp();
      const orders = [
         order('a', 'PENDING'),
         order('b', 'PREPARING'),
         order('c', 'READY'),
         order('d', 'SUSPENDED'),
         order('e', 'CANCELLED'),
      ];

      expect(await push(...orders)).toEqual({
         pushed: orders.map(({ externalId, status }) => ({
            externalId,
            status,
            addedTrackingNumbers: [],
         })),
         failures: [],
      });
      expect(api.pushes()).toEqual([
         'a NEW',
         'b PROCESSING',
         'c READY_FOR_SHIPMENT',
         'd SUSPENDED',
         'e CANCELLED',
      ]);
   });

   it.each([
      ['NEW', ['a SENT']],
      ['CANCELLED', ['a SENT']],
      ['SENT', []],
      ['PICKED_UP', []],
      ['RETURNED', []],
   ] as const)(
      'sends SENT for a shipped order, unless it is on its way: %s',
      async (fulfillmentStatus, sent) => {
         const api = setUp({ orders: [rawOrder('a', { fulfillmentStatus })] });

         expect(await push(order('a', 'SHIPPED'))).toEqual({
            pushed: [
               { externalId: 'a', status: 'SHIPPED', addedTrackingNumbers: [] },
            ],
            failures: [],
         });
         expect(api.pushes()).toEqual(sent);
      },
   );

   it("refuses a shipped order Allegro doesn't have", async () => {
      setUp();

      expect(await push(order('a', 'SHIPPED'))).toMatchObject({
         pushed: [],
         failures: [{ externalId: 'a', retryable: false }],
      });
   });

   it("doesn't ask Allegro when it has nothing to send", async () => {
      const api = setUp();
      const marked = { ...order('a', null), invalidTrackingNumbers: ['1'] };

      expect(await push(marked)).toEqual({
         pushed: [
            { externalId: 'a', status: null, addedTrackingNumbers: [] },
         ],
         failures: [],
      });
      expect(api.requests).toEqual([]);
   });

   it.each([
      [400, false],
      [401, true],
      [403, true],
      [404, false],
      [409, false],
      [422, false],
      [500, true],
   ])('a %i fails only its order, retryable: %s', async (status, retryable) => {
      setUp({
         answerPush: (id) => (id === 'bad' ? refusal(status) : undefined),
      });

      expect(await push(order('bad'), order('good'))).toEqual({
         pushed: [
               {
                  externalId: 'good',
                  status: 'READY',
                  addedTrackingNumbers: [],
               },
            ],
         failures: [
            {
               externalId: 'bad',
               reason: 'Failed to set the shipping status. No.',
               retryable,
            },
         ],
      });
   });

   it('sends hundreds of orders a few at once', async () => {
      let open = 0;
      let most = 0;
      const api = setUp({
         answerPush: async () => {
            open += 1;
            most = Math.max(most, open);
            await Promise.resolve();
            open -= 1;

            return new Response(null, { status: 204 });
         },
      });
      const orders = Array.from({ length: 300 }, (_, i) => order(`o${i}`));

      expect((await push(...orders)).pushed).toHaveLength(300);
      expect(api.pushes()).toHaveLength(300);
      expect(most).toBeGreaterThan(1);
      expect(most).toBeLessThanOrEqual(REQUESTS_AT_ONCE);
   });

   it('rejects when the account has to be connected again', async () => {
      setUp();
      store.getState().setUser(makeUser('alice'));

      await expect(push(order('a'))).rejects.toBeInstanceOf(AllegroError);
   });

   describe('when Allegro asks for a break', () => {
      it('sends everything after a break', async () => {
         startClock(1);

         let refused = 0;
         setUp({
            answerPush: () => (refused++ < 3 ? refusal(429) : undefined),
         });
         const orders = Array.from({ length: 12 }, (_, i) => order(`o${i}`));
         const pushing = push(...orders);

         await vi.advanceTimersByTimeAsync(MINUTE);
         expect(await pushing).toMatchObject({
            pushed: { length: 12 },
            failures: [],
         });
      });

      it('leaves the rest for next time when one is not enough', async () => {
         startClock(2);

         const api = setUp({ answerPush: () => refusal(429) });
         const orders = Array.from({ length: 300 }, (_, i) => order(`o${i}`));
         const pushing = push(...orders);

         await vi.advanceTimersByTimeAsync(2 * MINUTE);

         const { pushed, failures } = await pushing;

         expect(pushed).toEqual([]);
         expect(failures).toHaveLength(REQUESTS_AT_ONCE);
         expect(failures.every((f) => f.retryable)).toBe(true);
         expect(api.pushes()).toHaveLength(2 * REQUESTS_AT_ONCE);
      });

      it("fails a pull, instead of the orders it couldn't read", async () => {
         startClock(3);

         const { fetchMock } = setUp({
            orders: [rawOrder('sent', { fulfillmentStatus: 'SENT' })],
         });
         const answer = fetchMock.getMockImplementation()!;

         fetchMock.mockImplementation((input, init) =>
            new Request(input, init).url.endsWith('/shipments')
               ? Promise.resolve(refusal(429))
               : answer(input, init),
         );

         const failing = expect(
            adapter.pullNewOrders({ cursor: null }),
         ).rejects.toBeInstanceOf(AllegroError);

         await vi.advanceTimersByTimeAsync(2 * MINUTE);
         await failing;
      });
   });
});
