import type { FakeAccount } from '@wae/allegro/testing';
import { fakeAllegro, rawOrder, rawShipment } from '@wae/allegro/testing';
import { channelsTable, db } from '@wae/db';
import { recordingCopyOf } from '@wae/kernel';
import { newId } from '@wae/lib';
import { getOrders } from '@wae/order';
import { checkWapro, WaproError } from '@wae/wapro';
import { sql } from 'drizzle-orm';
import { testClient } from 'hono/testing';
import { describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { addAllegroUser } from '../test/allegro';
import { parseErrorBody } from '../test/error-body';

vi.mock('@wae/wapro', { spy: true });

const client = testClient(app);
const { order } = client;

const START_OF_TIME = { query: { finishedSince: '2026-01-01T00:00:00.000Z' } };

const worklist = async () =>
   (await (await order.worklist.$get(START_OF_TIME)).json()).data ?? [];
const attention = async () => (await (await order.attention.$get()).json()).data;
const sync = async () => (await (await order.sync.$post()).json()).data;

/** A connected account whose orders the test can change. */
function connect(
   name: string,
   orders: FakeAccount['orders'],
   overrides: Parameters<typeof addAllegroUser>[1] = {},
): FakeAccount {
   return {
      token: addAllegroUser(name, overrides).accessToken ?? '',
      offers: ['offer-1', 'offer-2'],
      orders,
      shipments: {},
   };
}

/** Links every offer to a product, so orders can be recorded. */
async function linkOffers() {
   const products = (await (await client.product.$get()).json()).data ?? [];
   const offers = (await (await client.offer.$get()).json()).data ?? [];

   for (const { id: offerId } of offers) {
      await client.offer.items.$put({
         json: { offerId, items: [{ productId: products[0].id, quantity: 1 }] },
      });
   }
}

/** What the web app sends along when it records the order. */
const seen = (orderId: string) =>
   db.transaction(async (tx) =>
      (await getOrders(tx, [orderId])).map((shown) => recordingCopyOf(shown)),
   );

const record = async (orderId: string, fiscalNumber = 'W000001') =>
   order.record.$post({
      json: {
         orders: await seen(orderId),
         receipts: [{ orderId, fiscalNumber }],
      },
   });

/** One order of alice's, pulled and ready to be recorded. */
async function pulledOrder() {
   const alice = connect('alice', [
      rawOrder('order-1', { offerIds: ['offer-1', 'offer-2'] }),
   ]);

   fakeAllegro({ alice });
   await sync();
   await linkOffers();

   const [{ id }] = await worklist();

   return { id, alice };
}

describe('POST /order/sync', () => {
   it('does not call Allegro when there are no accounts', async () => {
      const { fetchMock } = fakeAllegro({});

      await expect(sync()).resolves.toEqual([]);
      expect(fetchMock).not.toHaveBeenCalled();
   });

   it('saves the orders of every account, each in its own channel', async () => {
      const { ordersRequests } = fakeAllegro({
         alice: connect('alice', [rawOrder('order-1')]),
         bob: connect('bob', [rawOrder('order-2')]),
      });

      expect(await sync()).toEqual([
         { channel: 'alice', error: null },
         { channel: 'bob', error: null },
      ]);
      expect(
         Object.fromEntries(
            (await worklist()).map((o) => [o.channel.name, o.externalId]),
         ),
      ).toEqual({ alice: 'order-1', bob: 'order-2' });
      expect(ordersRequests()).not.toHaveLength(0);
   });

   it('goes on when one account fails, and keeps its cursor', async () => {
      vi.spyOn(console, 'error').mockReturnValue();
      const bob = connect('bob', [rawOrder('order-2')]);

      connect('alice', []);
      // Allegro knows no token of alice's.
      fakeAllegro({ bob });

      expect(await sync()).toEqual([
         { channel: 'alice', error: expect.any(String) },
         { channel: 'bob', error: null },
      ]);
      expect(await worklist()).toHaveLength(1);

      const channels = await db.select().from(channelsTable);

      expect(
         Object.fromEntries(channels.map((c) => [c.externalId, c.syncCursor])),
      ).toEqual({ alice: null, bob: '2026-12-01T10:00:00.000Z' });
   });

   it('saves the rest when Allegro cannot give some parcels, and pulls again', async () => {
      vi.spyOn(console, 'error').mockReturnValue();
      const alice = connect('alice', [rawOrder('order-1'), rawOrder('order-2')]);
      fakeAllegro({
         alice: { ...alice, shipments: { 'order-1': new Error('Down') } },
      });

      expect(await sync()).toEqual([
         { channel: 'alice', error: expect.stringContaining('Down') },
      ]);
      expect((await worklist()).map((o) => o.externalId)).toEqual(['order-2']);
      expect(await db.select().from(channelsTable)).toMatchObject([
         { syncCursor: null, lastSyncedAt: null },
      ]);

      fakeAllegro({ alice });
      expect(await sync()).toEqual([{ channel: 'alice', error: null }]);
      expect(await worklist()).toHaveLength(2);
   });

   it('pulls a seller connected under two names once', async () => {
      const alice = connect('alice', [rawOrder('order-1')]);

      addAllegroUser('alice-again', { allegroLogin: 'alice' });
      fakeAllegro({ alice });

      expect(await sync()).toHaveLength(1);
      expect(await worklist()).toHaveLength(1);
   });

   it('pulls through the connected one of a seller\'s accounts', async () => {
      // Its tokens are dead, and nobody confirmed the new code yet.
      addAllegroUser('a', {
         allegroLogin: 'seller',
         accessToken: null,
         deviceCode: { value: 'device', used: false },
      });
      const b = connect('b', [rawOrder('order-1')], { allegroLogin: 'seller' });
      fakeAllegro({ b });

      expect(await sync()).toEqual([{ channel: 'b', error: null }]);
      expect(await worklist()).toHaveLength(1);
   });

   it('runs once for simultaneous calls', async () => {
      const { ordersRequests } = fakeAllegro({
         alice: connect('alice', [rawOrder('order-1')]),
      });

      await Promise.all([sync(), sync()]);
      expect(ordersRequests()).toHaveLength(1);
   });
});

describe('an order WAE cannot save', () => {
   it('is listed with the reason, and the others are saved', async () => {
      vi.spyOn(console, 'error').mockReturnValue();
      fakeAllegro({
         alice: connect('alice', [rawOrder('order-1'), rawOrder('order-2')]),
      });
      await db.run(sql`
         CREATE TRIGGER refuse BEFORE INSERT ON orders
         WHEN NEW.external_id = 'order-1'
         BEGIN SELECT RAISE(ABORT, 'no room'); END
      `);

      try {
         expect(await sync()).toEqual([{ channel: 'alice', error: null }]);
      } finally {
         await db.run(sql`DROP TRIGGER refuse`);
      }

      expect((await worklist()).map((o) => o.externalId)).toEqual(['order-2']);
      expect((await attention())?.failures).toMatchObject([
         { externalId: 'order-1', reason: expect.stringContaining('no room') },
      ]);

      // It's fetched again, though the cursor has moved past it.
      await sync();
      expect(await worklist()).toHaveLength(2);
      expect((await attention())?.failures).toEqual([]);
   });
});

describe('POST /order/record', () => {
   it('records a receipt, and again changes nothing', async () => {
      const { id } = await pulledOrder();
      const first = (await (await record(id)).json()).data;

      expect(first).toMatchObject([
         { status: 'RECORDED', receipt: { fiscalNumber: 'W000001' } },
      ]);
      expect((await (await record(id)).json()).data).toEqual(first);
      expect((await record(id, 'W000002')).status).toBe(409);
   });

   it('records a receipt staff made in WAPRO, without linked products', async () => {
      fakeAllegro({ alice: connect('alice', [rawOrder('order-1')]) });
      await sync();

      const [{ id }] = await worklist();
      const use = async (number: string) =>
         order.record.$post({
            json: {
               orders: await seen(id),
               receipts: [{ orderId: id, fiscalNumber: 'W000001', number }],
            },
         });

      expect((await use(' ')).status).toBe(400);
      expect((await use('X 1')).status).toBe(409);
      expect((await worklist())[0].status).toBe('PENDING');
      expect((await (await use('P/000001/26')).json()).data).toMatchObject([
         { status: 'RECORDED', receipt: { number: 'P/000001/26' } },
      ]);
   });

   it('records an invoice that exists in WAPRO', async () => {
      const { id } = await pulledOrder();

      await order['document-type'].$put({
         json: { orderId: id, requiredDocumentType: 'INVOICE' },
      });

      const approve = async (number: string) =>
         order.record.$post({
            json: {
               orders: await seen(id),
               invoices: [{ orderId: id, number }],
            },
         });

      expect((await approve('XX 1/2026')).status).toBe(422);
      expect((await worklist())[0].status).toBe('PENDING');
      expect((await (await approve('FV 1/2026')).json()).data).toMatchObject([
         { status: 'RECORDED', invoice: { number: 'FV 1/2026' } },
      ]);
   });

   it('refuses an order without its own document', async () => {
      fakeAllegro({
         alice: connect('alice', [rawOrder('order-1'), rawOrder('order-2')]),
      });
      await sync();

      const ids = (await worklist()).map(({ id }) => id);

      for (const orderId of ids) {
         await order['document-type'].$put({
            json: { orderId, requiredDocumentType: 'INVOICE' },
         });
      }

      const orders = (await Promise.all(ids.map(seen))).flat();
      const invoice = { orderId: ids[0], number: 'FV 1/2026' };
      const response = await order.record.$post({
         json: { orders, invoices: [invoice, invoice] },
      });

      expect(response.status).toBe(400);
      expect((await worklist()).map(({ status }) => status)).toEqual([
         'PENDING',
         'PENDING',
      ]);
   });

   it('refuses an order that changed since staff saw it', async () => {
      const { id, alice } = await pulledOrder();
      const orders = await seen(id);

      alice.orders = [
         rawOrder('order-1', {
            offerIds: ['offer-1'],
            updatedAt: '2026-12-02T10:00:00.000Z',
         }),
      ];
      await sync();

      const response = await order.record.$post({
         json: { orders, receipts: [{ orderId: id, fiscalNumber: 'W000001' }] },
      });

      expect(response.status).toBe(409);
      expect(parseErrorBody(await response.json()).error.message).toContain(
         '0 items, not 1',
      );
      expect((await worklist())[0].status).toBe('PENDING');
   });

   it('leaves the order pending when its receipt fails', async () => {
      fakeAllegro({ alice: connect('alice', [rawOrder('order-1')]) });
      await sync();

      const [{ id }] = await worklist();
      const response = await record(id);

      // Its offer has no product.
      expect(response.status).toBe(422);
      expect(parseErrorBody(await response.json()).error.message).toContain(
         "isn't linked",
      );
      expect((await worklist())[0]).toMatchObject({
         status: 'PENDING',
         receipt: null,
      });
   });

   it('changes nothing when WAPRO does not answer', async () => {
      fakeAllegro({ alice: connect('alice', [rawOrder('order-1')]) });
      await sync();
      const [{ id }] = await worklist();
      vi.mocked(checkWapro).mockRejectedValueOnce(
         new WaproError('UPSTREAM_TIMEOUT', "WAPRO isn't answering."),
      );

      const response = await record(id);

      expect(response.status).toBe(504);
      expect(parseErrorBody(await response.json()).error.message).toBe(
         "WAPRO isn't answering.",
      );
      expect((await worklist())[0].status).toBe('PENDING');
   });

   it.each(['', '{'])('answers 400 for a body that is not JSON: "%s"', async (body) => {
      const response = await app.request('/order/record', {
         method: 'POST',
         body,
         headers: { 'Content-Type': 'application/json' },
      });

      expect(response.status).toBe(400);
   });

   it.each([[{}], [{ receipts: [] }]])('refuses %o', async (json) => {
      const response = await app.request('/order/record', {
         method: 'POST',
         body: JSON.stringify(json),
         headers: { 'Content-Type': 'application/json' },
      });

      expect(response.status).toBe(400);
   });
});

describe('a recorded order the channel removes items from', () => {
   it('needs a refund when it was shipped, until staff confirm it', async () => {
      const { id, alice } = await pulledOrder();

      await record(id);
      alice.shipments = {
         'order-1': [
            rawShipment('parcel', ['order-1-line-0', 'order-1-line-1']),
         ],
      };
      for (const offerIds of [['offer-1', 'offer-2'], ['offer-1']]) {
         alice.orders = [
            {
               ...rawOrder('order-1', { offerIds }),
               fulfillment: {
                  status: 'SENT',
                  shipmentSummary: { lineItemsSent: 'ALL' },
               },
            },
         ];
         await sync();
      }

      const [needing] = (await attention())?.toRefund ?? [];

      expect(needing.fulfillment?.status).toBe('SHIPPED');

      const removed = needing.positions.find((p) => p.sourceQuantity === 0);
      const refunded = await order.refunds.$post({
         json: {
            orderId: id,
            refunds: [
               {
                  id: newId(),
                  positionId: removed?.id ?? '',
                  amount: 10_000,
                  quantity: 1,
               },
            ],
         },
      });

      expect((await refunded.json()).data).toMatchObject([
         {
            status: 'PARTIALLY_REFUNDED',
            fulfillment: { status: 'PARTIALLY_RETURNED' },
         },
      ]);
      expect((await attention())?.toRefund).toEqual([]);
   });

   it('saves all refunds of a request or none', async () => {
      const { id } = await pulledOrder();

      await record(id);

      const [{ positions }] = await worklist();
      const [item] = positions.filter((p) => p.kind === 'PRODUCT');
      const response = await order.refunds.$post({
         json: {
            orderId: id,
            refunds: [
               { id: newId(), positionId: item.id, amount: 100, quantity: 1 },
               { id: newId(), positionId: null, amount: 99_999_999 },
            ],
         },
      });

      expect(response.status).toBe(422);
      expect((await worklist())[0]).toMatchObject({
         status: 'RECORDED',
         refunds: [],
      });
   });
});

describe('staff changes', () => {
   it('cancel, restore and hold an order', async () => {
      const { id } = await pulledOrder();
      const cancelled = await order.cancel.$post({ json: [id] });

      expect((await cancelled.json()).data).toMatchObject([
         { status: 'CANCELLED', cancelledBy: 'STAFF' },
      ]);

      const restored = await order.restore.$post({ json: [id] });

      expect((await restored.json()).data).toMatchObject([
         { status: 'PENDING' },
      ]);
      await order['shipping-status'].$put({
         json: { orderId: id, status: 'SUSPENDED' },
      });
      expect((await record(id)).status).toBe(422);
   });

   it('deliver an order by hand, take items back and undo it', async () => {
      const { id } = await pulledOrder();

      await order.delivered.$put({ json: { orderId: id, delivered: true } });

      const [{ positions }] = await worklist();
      const [mug] = positions;
      const setReturned = (quantity: number) =>
         order['returned-items'].$put({
            json: { positions: [{ positionId: mug.id, quantity }] },
         });

      expect((await (await setReturned(1)).json()).data).toMatchObject([
         { fulfillment: { status: 'PARTIALLY_RETURNED' } },
      ]);

      // One of the two fails, so the first one isn't saved either.
      const refused = await order['returned-items'].$put({
         json: {
            positions: [
               { positionId: mug.id, quantity: 0 },
               { positionId: mug.id, quantity: 999 },
            ],
         },
      });
      const [kept] = await worklist();

      expect(refused.status).toBe(422);
      expect(kept.positions.find((p) => p.id === mug.id)).toMatchObject({
         returnedQuantity: 1,
      });
      expect((await (await setReturned(0)).json()).data).toMatchObject([
         { fulfillment: { status: 'DELIVERED' } },
      ]);
   });
});

describe('PUT /order/tracking-window', () => {
   it('turns tracking off and on', async () => {
      const { id } = await pulledOrder();
      const choose = (window: string | null) =>
         order['tracking-window'].$put({ json: { orderId: id, window } });

      expect((await (await choose('0')).json()).data).toMatchObject([
         { trackedOrder: { window: 0, until: expect.any(String) } },
      ]);
      expect((await (await choose(null)).json()).data).toMatchObject([
         { trackedOrder: { window: null, until: null } },
      ]);
   });
});

describe('failed imports', () => {
   it('are listed until staff dismiss them', async () => {
      fakeAllegro({
         alice: connect('alice', [
            {
               ...rawOrder('order-1'),
               summary: { totalToPay: { amount: '1.00', currency: 'PLN' } },
            },
         ]),
      });
      await sync();

      const failures = (await attention())?.failures ?? [];

      expect(failures).toMatchObject([
         { externalId: 'order-1', orderId: null, channel: { name: 'alice' } },
      ]);

      const keep = (window: string) =>
         order.failures.window.$put({
            json: { failureId: failures[0].id, window },
         });

      expect((await keep('soon')).status).toBe(400);
      expect((await keep('-1')).status).toBe(200);
      expect((await attention())?.failures).toMatchObject([
         { dismissWindow: -1 },
      ]);
      await order.failures.dismiss.$post({
         json: { failureId: failures[0].id },
      });
      expect((await attention())?.failures).toEqual([]);
   });
});

describe('/mock', () => {
   it('is closed while Allegro is real', async () => {
      const response = await client.mock.orders.$get();

      expect(response.status).toBe(404);
      expect((await (await client.mock.$get()).json()).data).toEqual({
         allegro: false,
         wapro: true,
      });
   });
});
