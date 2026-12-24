import { setImmediate } from 'node:timers/promises';
import { fakeAllegro, rawOrder } from '@wae/allegro/testing';
import { overviewSchema } from '@wae/contract';
import { db, filePath, initDb, ordersTable } from '@wae/db';
import { recordOrders } from '@wae/order';
import * as wapro from '@wae/wapro';
import { testClient } from 'hono/testing';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../app';
import { connect, linkOffers, seen, sync } from '../test/orders';

vi.mock('@wae/wapro', { spy: true });

const client = testClient(app);

const SYNCED_AT = '2026-12-23T13:00:00.000Z';
/** Wednesday, 14:20 in Poland. */
const AT = '2026-12-23T13:20:00.000Z';

beforeEach(() => {
   vi.useFakeTimers({ toFake: ['Date'], now: new Date(SYNCED_AT) });
});

afterEach(() => {
   vi.useRealTimers();
});

/** What a successful answer has, as it is sent. */
async function dataOf(
   response: Awaited<ReturnType<typeof client.overview.$get>>,
) {
   const { data, error } = await response.json();

   expect(response.status).toBe(200);
   expect(error).toBeNull();

   if (!data) {
      throw new Error('GET /overview gave no data.');
   }

   return data;
}

async function overviewAtAt() {
   vi.setSystemTime(new Date(AT));

   return dataOf(await client.overview.$get());
}

/** An Allegro order whose items were all bought at that time. */
function orderBoughtAt(
   boughtAt: string,
   ...args: Parameters<typeof rawOrder>
): ReturnType<typeof rawOrder> {
   const order = rawOrder(...args);

   return {
      ...order,
      lineItems: order.lineItems.map((item) => ({ ...item, boughtAt })),
   };
}

const orderIds = async () =>
   new Map(
      (
         (
            await (
               await client.order.worklist.$get({
                  query: { finishedSince: '2026-01-01T00:00:00.000Z' },
               })
            ).json()
         ).data ?? []
      ).map(({ externalId, id }) => [externalId, id]),
   );

async function idOf(externalId: string): Promise<string> {
   const id = (await orderIds()).get(externalId);

   if (!id) {
      throw new Error(`The order ${externalId} isn't on the work list.`);
   }

   return id;
}

describe('GET /overview', () => {
   it('answers with the contract for an empty database', async () => {
      const data = await overviewAtAt();
      const parsed: unknown = JSON.parse(
         JSON.stringify(data),
         (key, value: unknown) =>
            key.endsWith('At') && typeof value === 'string'
               ? new Date(value)
               : value,
      );

      // Parsing drops unknown fields, so this also finds ones too many.
      expect(v.parse(overviewSchema, parsed)).toEqual(parsed);
      expect(data).toMatchObject({
         calculatedAt: AT,
         stockSyncedAt: null,
      });
   });

   it('answers from the last sync while WAPRO is down', async () => {
      const { fetchMock } = fakeAllegro({
         alice: connect('alice', [
            orderBoughtAt('2026-12-22T10:00:00.000Z', 'pending'),
         ]),
      });

      await sync();
      // The fake WAPRO has 30 of it.
      await linkOffers('Produkt testowy #3');

      vi.setSystemTime(new Date(AT));
      vi.mocked(wapro.getProducts).mockRejectedValueOnce(
         new wapro.WaproError('UPSTREAM_TIMEOUT', "WAPRO isn't answering."),
      );
      expect((await client.product.$get()).status).toBe(504);

      const waproCalls = Object.values(wapro).filter((exported) =>
         vi.isMockFunction(exported),
      );

      expect(waproCalls).toContain(wapro.getProducts);
      waproCalls.forEach((call) => call.mockClear());
      fetchMock.mockClear();

      const { stockSyncedAt, offers } = await overviewAtAt();

      expect(stockSyncedAt).toBe(SYNCED_AT);
      // The pending order needs one of the 30.
      expect(offers.month).toMatchObject([
         { title: 'Offer offer-1', units: 1, stock: 29 },
      ]);
      expect(fetchMock).not.toHaveBeenCalled();

      for (const call of waproCalls) {
         expect(call).not.toHaveBeenCalled();
      }
   });
});

describe('GET /overview while an order is being recorded', () => {
   it('is for the moment after that, so the order counts', async () => {
      const recordedAt = '2026-12-23T13:21:00.000Z';
      const endedAt = '2026-12-23T13:22:00.000Z';

      fakeAllegro({
         alice: connect('alice', [
            orderBoughtAt('2026-12-23T12:21:00.000Z', 'pending'),
         ]),
      });
      await sync();
      await linkOffers();

      const orders = await seen(await idOf('pending'));
      // initDb() gives the open database: `db` only passes calls on to it.
      const transaction = vi.spyOn(initDb(filePath ?? ''), 'transaction');
      const answers: Array<ReturnType<typeof client.overview.$get>> = [];

      vi.setSystemTime(new Date(AT));
      await db.transaction(async (tx) => {
         // Not awaited: it can only go on once this transaction ends.
         answers.push(client.overview.$get());
         await setImmediate();
         // This transaction, and the request's, which waits for it.
         expect(transaction).toHaveBeenCalledTimes(2);

         vi.setSystemTime(new Date(recordedAt));
         await recordOrders(tx, orders);
         vi.setSystemTime(new Date(endedAt));
      });

      const { calculatedAt, recording } = await dataOf(await answers[0]);

      expect(await db.select().from(ordersTable)).toMatchObject([
         { status: 'RECORDED', recordedAt: new Date(recordedAt) },
      ]);
      expect(calculatedAt).toBe(endedAt);
      expect(recording.at(-1)).toEqual({
         day: '2026-12-23',
         orders: 1,
         minutes: 60,
      });
   });
});
