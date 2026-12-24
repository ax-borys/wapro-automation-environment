import { seedChannel } from '@wae/test';
import { db, ordersTable, trackedOrdersTable } from '@wae/db';
import { isOnWorklist } from '@wae/kernel';
import { beforeEach, describe, expect, it } from 'vitest';
import {
   cancelOrders,
   changeShippingStatus,
   restoreOrders,
   dismissFailure,
   getFinishedOrders,
   getImportFailures,
   getOrders,
   getOrdersToRefund,
   getWorklist,
   setTrackingWindow,
} from '../index';
import {
   channelOrder,
   later,
   mug,
   parcel,
   record,
   save,
   spoon,
   storedOrder,
} from './fixtures';

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

let channelId = '';
beforeEach(async () => {
   ({ id: channelId } = await seedChannel());
});

const externalIds = (orders: Array<{ externalId: string }>) =>
   orders.map((o) => o.externalId).sort();

/** Also checks that `isOnWorklist()`, which the web app uses, says the same. */
const worklist = async (finishedSince: Date) => {
   const ids = (await db.select().from(ordersTable)).map(({ id }) => id);
   const { found, stored } = await db.transaction(async (tx) => ({
      found: await getWorklist(tx, { finishedSince }),
      stored: await getOrders(tx, ids),
   }));

   expect(externalIds(found)).toEqual(
      externalIds(stored.filter((order) => isOnWorklist(order, finishedSince))),
   );

   return found;
};
const finished = (from: Date, to: Date) =>
   db.transaction((tx) => getFinishedOrders(tx, { from, to }));
const toRefund = () => db.transaction(getOrdersToRefund);
const failures = () => db.transaction(getImportFailures);

/** Without the ones finished lately. */
const listed = async () => externalIds(await worklist(ago(-1)));

describe('getWorklist() and getFinishedOrders()', () => {
   it('keep finished orders by when they were finished', async () => {
      await save(channelId, [
         channelOrder({ externalId: 'recorded', shipments: [parcel()] }),
      ]);
      await record((await storedOrder()).id);
      await save(channelId, [
         channelOrder({ externalId: 'cancelled', cancelledAt: later(0) }),
         channelOrder({ externalId: 'pending' }),
      ]);

      expect(externalIds(await worklist(ago(1)))).toEqual([
         'cancelled',
         'pending',
         'recorded',
      ]);
      expect(externalIds(await worklist(ago(-1)))).toEqual(['pending']);
      expect(externalIds(await finished(ago(1), ago(-1)))).toEqual([
         'cancelled',
         'recorded',
      ]);
      expect(await finished(ago(3), ago(2))).toEqual([]);
   });

   it('keeps a recorded order until every item has a parcel', async () => {
      const pull = (shipments: ReturnType<typeof channelOrder>['shipments']) =>
         save(channelId, [channelOrder({ shipments })], ['order-1']);

      await save(channelId, [channelOrder()]);
      const { id } = await storedOrder();
      await record(id);
      expect(await listed()).toEqual(['order-1']);

      await pull([parcel('A', ['line-1'])]);
      expect(await listed()).toEqual(['order-1']);

      await pull([parcel('A', ['line-1']), parcel('B', ['line-2'])]);
      expect(await listed()).toEqual([]);
   });

   it('drops a recorded order staff stopped following', async () => {
      await save(channelId, [channelOrder()]);
      const { id: orderId } = await storedOrder();
      await record(orderId);
      await db.transaction((tx) =>
         setTrackingWindow(tx, { orderId, window: 0 }),
      );

      expect(await worklist(ago(-1))).toEqual([]);
   });

   it('keeps a recorded order whose shipping is suspended', async () => {
      await save(channelId, [channelOrder()]);
      const { id: orderId } = await storedOrder();
      await record(orderId);
      await db.transaction((tx) =>
         changeShippingStatus(tx, { orderId, status: 'SUSPENDED' }),
      );

      expect((await storedOrder()).fulfillment?.status).toBe('SUSPENDED');
      expect(await listed()).toEqual(['order-1']);
   });

   it('drops an unshipped order whose tracking has ended', async () => {
      await save(channelId, [channelOrder()]);
      await record((await storedOrder()).id);

      await db.update(trackedOrdersTable).set({ until: ago(-1) });
      expect(await listed()).toEqual(['order-1']);

      await db.update(trackedOrdersTable).set({ until: ago(1) });
      expect(await listed()).toEqual([]);
   });

   it('leaves out unshipped orders of the old database', async () => {
      await save(channelId, [channelOrder()]);
      await record((await storedOrder()).id);
      // Converted orders have no row here: nothing fetches them.
      await db.delete(trackedOrdersTable);

      expect(await worklist(ago(-1))).toEqual([]);
   });
});

describe('getOrdersToRefund()', () => {
   it('finds shipped orders the channel removed items from', async () => {
      await save(channelId, [channelOrder({ shipments: [parcel()] })]);
      await record((await storedOrder()).id);

      expect(await toRefund()).toEqual([]);

      await save(
         channelId,
         [
            channelOrder({
               sourceUpdatedAt: later(1),
               shipments: [parcel()],
               positions: [mug, { ...spoon, quantity: 0 }],
            }),
         ],
         ['order-1'],
      );
      expect(externalIds(await toRefund())).toEqual(['order-1']);
   });
});

describe('getImportFailures()', () => {
   it('says whether the order is in WAE, until staff dismiss it', async () => {
      await save(channelId, [channelOrder()]);
      const { id: orderId } = await storedOrder();

      await save(channelId, [
         channelOrder({ sourceUpdatedAt: later(1), total: 1 }),
         channelOrder({ externalId: 'new', total: 1 }),
      ]);

      const open = await failures();

      expect(open).toHaveLength(2);
      expect(open).toContainEqual(
         expect.objectContaining({ externalId: 'order-1', orderId }),
      );
      expect(open).toContainEqual(
         expect.objectContaining({
            externalId: 'new',
            orderId: null,
            channel: {
               type: 'ALLEGRO',
               name: 'Allegro',
               retryWindow: 3 * 24 * 60 * 60,
            },
         }),
      );

      for (const { id: failureId } of open) {
         await db.transaction((tx) => dismissFailure(tx, { failureId }));
      }
      expect(await failures()).toEqual([]);
   });
});

describe('recording an order with no items left', () => {
   it('is refused, also after staff restored the order', async () => {
      await save(channelId, [channelOrder()]);
      await save(channelId, [
         channelOrder({
            sourceUpdatedAt: later(1),
            cancelledAt: later(1),
            positions: [
               { ...mug, quantity: 0 },
               { ...spoon, quantity: 0 },
            ],
         }),
      ]);
      const { id } = await storedOrder();

      await expect(record(id)).rejects.toThrow('CANCELLED');
      await db.transaction((tx) => restoreOrders(tx, [id]));
      await expect(record(id)).rejects.toThrow('PENDING, CANCELLED');
      await expect(
         db.transaction((tx) => cancelOrders(tx, [id])),
      ).resolves.toHaveLength(1);
   });
});
