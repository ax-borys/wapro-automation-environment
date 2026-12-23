import type { FakeAccount } from '@wae/allegro/testing';
import { fakeAllegro, rawOrder, rawShipment } from '@wae/allegro/testing';
import { jsonResponse } from '@wae/test';
import { testClient } from 'hono/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { addAllegroUser, allegroStore } from '../test/allegro';
import { pushesDone } from './push-shipping';

const { order } = testClient(app);

const sync = async () => (await (await order.sync.$post()).json()).data;
const worklist = async () =>
   (
      await (
         await order.worklist.$get({
            query: { finishedSince: '2026-01-01T00:00:00.000Z' },
         })
      ).json()
   ).data ?? [];

const down = () => jsonResponse({ errors: [{ message: 'Down.' }] }, 503);

/** Alice's account with that many orders, already pulled. */
async function pulledOrders(count = 1) {
   const alice: FakeAccount = {
      token: addAllegroUser('alice').accessToken ?? '',
      offers: ['offer-1'],
      orders: Array.from({ length: count }, (_, i) =>
         rawOrder(`order-${i + 1}`),
      ),
   };
   const api = fakeAllegro({ alice });

   await sync();

   return { alice, api, ids: (await worklist()).map((o) => o.id) };
}

const setStatus = (orderId: string, status: 'READY' | 'SUSPENDED') =>
   order['shipping-status'].$put({ json: { orderId, status } });

/** An answer the test gives later. */
function deferred<T>() {
   const resolvers: Array<(value: T) => void> = [];
   const promise = new Promise<T>((resolve) => {
      resolvers.push(resolve);
   });

   return { promise, resolve: (value: T) => resolvers[0](value) };
}

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
   logged = vi.spyOn(console, 'error').mockReturnValue();
});

describe('telling the channel what staff changed', () => {
   it('sends every order of a bulk change once', async () => {
      const { api, ids } = await pulledOrders(30);

      await order.cancel.$post({ json: ids });
      await pushesDone();

      expect(api.pushes().sort()).toEqual(
         Array.from({ length: 30 }, (_, i) => `order-${i + 1} CANCELLED`).sort(),
      );
      await sync();
      expect(api.pushes()).toHaveLength(30);
   });

   it("doesn't make staff wait for the channel", async () => {
      const { alice, api, ids } = await pulledOrders();
      const { promise, resolve } = deferred<Response>();

      alice.answerPush = () => promise;

      // Answered although Allegro didn't.
      expect((await setStatus(ids[0], 'READY')).status).toBe(200);
      resolve(new Response(null, { status: 204 }));
      await pushesDone();
      expect(api.pushes()).toEqual(['order-1 READY_FOR_SHIPMENT']);
   });

   it('sends a failed push again with the next sync', async () => {
      const { alice, api, ids } = await pulledOrders();

      alice.answerPush = down;
      await order.cancel.$post({ json: ids });
      await pushesDone();
      expect(logged).toHaveBeenCalledWith(
         expect.stringContaining('trying again later'),
      );

      alice.answerPush = undefined;
      await sync();
      await sync();

      expect(api.pushes()).toEqual(['order-1 CANCELLED', 'order-1 CANCELLED']);
      expect(alice.orders[0].fulfillment).toMatchObject({
         status: 'CANCELLED',
      });
   });

   it('lets the buyer cancel right after staff cancelled and restored', async () => {
      const { alice, api, ids } = await pulledOrders();

      await order.cancel.$post({ json: ids });
      await pushesDone();
      await order.restore.$post({ json: ids });
      await pushesDone();
      expect(api.pushes()).toEqual(['order-1 CANCELLED', 'order-1 NEW']);

      // No pull has shown the order as restored yet.
      alice.orders[0].status = 'CANCELLED';
      await sync();

      expect(await worklist()).toMatchObject([
         { status: 'CANCELLED', cancelledBy: 'CHANNEL' },
      ]);
   });

   it("doesn't repeat what the channel refused", async () => {
      const { alice, api, ids } = await pulledOrders();

      alice.answerPush = () => jsonResponse({ errors: [] }, 422);
      await setStatus(ids[0], 'READY');
      await pushesDone();
      await sync();

      expect(api.pushes()).toHaveLength(1);
      expect((await worklist())[0].fulfillment?.status).toBe('READY');
   });

   it('keeps syncing orders while pushing fails', async () => {
      const { alice, ids } = await pulledOrders();

      alice.answerPush = down;
      await setStatus(ids[0], 'READY');
      alice.orders = [...alice.orders, rawOrder('order-2')];

      expect(await sync()).toEqual([{ channel: 'alice', error: null }]);
      expect(await worklist()).toHaveLength(2);
   });

   it("isn't undone by a pull that started before it", async () => {
      const { api, ids } = await pulledOrders();
      const answer = api.fetchMock.getMockImplementation()!;
      const { promise, resolve } = deferred<null>();

      // Allegro reads its orders, but its answer is slow.
      api.fetchMock.mockImplementation(async (input, init) => {
         const isPull = (input instanceof Request ? input : new Request(input, init)).method === 'GET';
         const response = await answer(input, init);

         if (isPull) {
            await promise;
         }

         return response;
      });

      const asked = api.ordersRequests().length;
      const syncing = sync();

      await vi.waitFor(() => {
         expect(api.ordersRequests().length).toBeGreaterThan(asked);
      });
      await setStatus(ids[0], 'READY');
      // Time enough for a push that doesn't wait for the pull.
      await Promise.race([
         pushesDone(),
         new Promise((done) => {
            setTimeout(done, 200);
         }),
      ]);
      expect(api.pushes()).toEqual([]);
      resolve(null);
      await syncing;
      await pushesDone();

      expect((await worklist())[0].fulfillment).toMatchObject({
         status: 'READY',
         channelStatus: 'READY',
      });
   });

   it('sends a parcel marked invalid, then valid again', async () => {
      const { alice, api, ids } = await pulledOrders();

      alice.shipments = { 'order-1': [rawShipment('parcel')] };
      alice.orders = [rawOrder('order-1', { fulfillmentStatus: 'SENT' })];
      await sync();

      const [{ shipments }] = await worklist();
      const numbers = shipments.flatMap((s) => s.trackingNumbers);

      for (const marked of [true, false]) {
         await order['tracking-numbers'].$put({
            json: { ids: numbers.map((n) => n.id), marked },
         });
         await pushesDone();
      }

      expect(ids).toHaveLength(1);
      expect(api.pushes()).toEqual(['order-1 NEW', 'order-1 SENT']);
      expect((await worklist())[0].fulfillment?.status).toBe('SHIPPED');
   });

   it('waits for an account that is disconnected', async () => {
      const { alice, api, ids } = await pulledOrders();

      allegroStore.setState({ _users: {} });
      await setStatus(ids[0], 'SUSPENDED');
      await pushesDone();
      expect(api.pushes()).toEqual([]);

      alice.token = addAllegroUser('alice').accessToken ?? '';
      await sync();
      expect(api.pushes()).toEqual(['order-1 SUSPENDED']);
   });
});
