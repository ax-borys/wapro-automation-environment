import type { FulfillmentPush, TrackOrdersInput } from '@wae/contract';
import { formBody, jsonResponse, mockFetch } from '@wae/test';
import { describe, expect, it } from 'vitest';
import { createAllegroAdapter } from '../../adapter';
import type { User } from '../../store/store';
import { store } from '../../store/store';
import {
   expiredToken,
   fakeAllegro,
   freshToken,
   makeUser,
   rawOrder,
   tokenResponse,
} from '../../testing';

/** Made for seller A's account "x". */
const adapter = createAllegroAdapter('x', 'seller_a');

const tracked: TrackOrdersInput['orders'][number] = {
   externalId: 'order-1',
   sourceUpdatedAt: new Date('2026-12-01T10:00:00.000Z'),
   recorded: false,
};
const changed: FulfillmentPush = {
   externalId: 'order-1',
   status: 'READY',
   newTrackingNumbers: [],
   invalidTrackingNumbers: [],
   validTrackingNumbers: [],
};

const pull = () => adapter.pullNewOrders({ cursor: null });
const steps = [
   ['pulling', pull],
   ['tracking', () => adapter.trackOrders({ orders: [tracked] })],
   ['pushing', () => adapter.pushFulfillment({ orders: [changed] })],
] as const;

const anotherSellers = expect.objectContaining({
   code: 'UNPROCESSABLE',
   message: 'The account "x" is connected to another Allegro seller now.',
});

const code = (value: string, used = false) => ({ value, used });
const x = () => store.getState().getUserByName('x');

/** "x" is removed and added again. */
const replaceWith = (user: User) => {
   store.getState().removeUser('x');
   store.getState().setUser(user);
};

const connectedTo = (login: string) =>
   makeUser('x', {
      accessToken: freshToken(login),
      refreshToken: freshToken(login),
      allegroLogin: login,
      deviceCode: code(`device-${login}`, true),
   });

/** Seller A's account, whose access token has to be renewed. */
const toRenew = (overrides: Partial<User> = {}) =>
   makeUser('x', {
      accessToken: expiredToken('seller_a'),
      refreshToken: freshToken('seller_a'),
      allegroLogin: 'seller_a',
      deviceCode: code('device-old', true),
      ...overrides,
   });

const accepted = () =>
   tokenResponse(freshToken('seller_a'), freshToken('seller_a'));
const refused = () => jsonResponse({ error: 'invalid_grant' }, 400);

describe('an account that is another seller\'s now', () => {
   it.each(steps)('fails %s without a request', async (_, step) => {
      const other = connectedTo('seller_b');
      store.getState().setUser(other);
      const { requests } = fakeAllegro({
         b: {
            token: other.accessToken ?? '',
            orders: [rawOrder('order-1')],
            offers: ['offer-1'],
         },
      });

      await expect(step()).rejects.toEqual(anotherSellers);
      expect(requests).toEqual([]);
   });

   it.each(steps)(
      'fails %s when it has no seller yet, and leaves its code waiting',
      async (_, step) => {
         const added = makeUser('x', { deviceCode: code('device-new') });
         store.getState().setUser(added);
         const { requests } = mockFetch(accepted);

         await expect(step()).rejects.toEqual(anotherSellers);
         expect(requests).toEqual([]);
         expect(x()).toEqual(added);
      },
   );

   it('fails a pull that has its orders, but not their offers', async () => {
      const [a, b] = [connectedTo('seller_a'), connectedTo('seller_b')];
      store.getState().setUser(a);
      const api = fakeAllegro({
         a: {
            token: a.accessToken ?? '',
            orders: [rawOrder('order-1')],
            offers: ['offer-1'],
            shipments: {
               'order-1': () => {
                  replaceWith(b);
                  return jsonResponse({ shipments: [] });
               },
            },
         },
         b: { token: b.accessToken ?? '', orders: [], offers: ['offer-1'] },
      });

      await expect(pull()).rejects.toEqual(anotherSellers);
      expect(api.requests).toHaveLength(2);
      expect(x()).toEqual(b);
   });
});

describe('an account replaced while Allegro answers', () => {
   const added = () => makeUser('x', { deviceCode: code('device-new') });

   it.each([
      ['accepts the refresh token', accepted, added, toRenew()],
      ['refuses the refresh token', refused, added, toRenew()],
      [
         'accepts the refresh token',
         accepted,
         () => connectedTo('seller_b'),
         toRenew(),
      ],
      [
         'refuses the refresh token',
         refused,
         () => connectedTo('seller_b'),
         toRenew(),
      ],
      [
         'accepts the code',
         accepted,
         added,
         toRenew({ refreshToken: null, deviceCode: code('device-old') }),
      ],
      [
         'refuses the code',
         refused,
         () => connectedTo('seller_b'),
         toRenew({ refreshToken: null, deviceCode: code('device-old') }),
      ],
   ])('is left alone when it %s', async (_, answer, replacement, before) => {
      const after = replacement();
      store.getState().setUser(before);
      const { requests } = mockFetch(() => {
         replaceWith(after);
         return answer();
      });

      await expect(pull()).rejects.toEqual(anotherSellers);
      expect(requests).toHaveLength(1);
      expect(x()).toEqual(after);
   });

   it.each([
      ['accepts', accepted],
      ['refuses', refused],
   ])(
      'is left alone when it %s the old token, also if the seller is the same',
      async (_, answer) => {
         const after = connectedTo('seller_a');
         store.getState().setUser(toRenew());
         const { requests } = mockFetch(() => {
            replaceWith(after);
            return answer();
         });

         await expect(pull()).rejects.toMatchObject({
            code: 'UNPROCESSABLE',
            message: expect.stringContaining('connected again'),
         });
         expect(requests).toHaveLength(1);
         expect(x()).toEqual(after);
      },
   );

   it('fails when it was removed', async () => {
      store.getState().setUser(toRenew());
      mockFetch(() => {
         store.getState().removeUser('x');
         return accepted();
      });

      await expect(pull()).rejects.toMatchObject({ code: 'INVALID_REFERENCE' });
      expect(x()).toBeUndefined();
   });
});

describe('an account that stays the seller\'s', () => {
   it('works with its new tokens once the seller approved a new code', async () => {
      const token = freshToken('seller_a');
      store.getState().setUser(toRenew({ refreshToken: null }));
      const api = fakeAllegro({
         a: { token, orders: [rawOrder('order-1')], offers: ['offer-1'] },
      });
      const answer = api.fetchMock.getMockImplementation()!;
      const sent: Array<string | undefined> = [];

      api.fetchMock.mockImplementation(async (input, init) => {
         const request = new Request(input, init);

         if (request.url === 'https://allegro.pl/auth/oauth/token') {
            sent.push(formBody(await request.text()).device_code);
            return tokenResponse(token, freshToken('seller_a'));
         }

         return answer(input, init);
      });
      await expect(pull()).rejects.toMatchObject({ code: 'UNPROCESSABLE' });

      store.getState().setDeviceCode('x', code('device-new'));

      expect((await pull()).orders).toMatchObject([{ externalId: 'order-1' }]);
      expect(sent).toEqual(['device-new']);
   });

   it('keeps its renewed tokens when a new code was asked for meanwhile', async () => {
      const token = freshToken('seller_a');
      store.getState().setUser(toRenew());
      const api = fakeAllegro({ a: { token, orders: [], offers: [] } });
      const answer = api.fetchMock.getMockImplementation()!;

      api.fetchMock.mockImplementation(async (input, init) => {
         if (
            new Request(input, init).url ===
            'https://allegro.pl/auth/oauth/token'
         ) {
            store.getState().setDeviceCode('x', code('device-new'));
            return tokenResponse(token, freshToken('seller_a'));
         }

         return answer(input, init);
      });

      expect((await pull()).orders).toEqual([]);
      expect(x()).toMatchObject({
         accessToken: token,
         deviceCode: code('device-new'),
      });
   });

   it('makes no request with a renewed token that is another seller\'s', async () => {
      store.getState().setUser(toRenew());
      const { requests } = mockFetch(() =>
         tokenResponse(freshToken('seller_b'), freshToken('seller_b')),
      );

      await expect(pull()).rejects.toEqual(anotherSellers);
      expect(requests).toHaveLength(1);
   });
});
