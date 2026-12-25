import type { Tx } from '@wae/db';
import { db, ordersTable } from '@wae/db';
import { newId } from '@wae/lib';
import type { RecordingCopy } from '@wae/contract';
import type { OrderMove, OrderStatus } from '@wae/kernel';
import { canMoveOrder, isMoveDone, recordingCopyOf } from '@wae/kernel';
import { seedChannel, seedOrder } from '@wae/test';
import { eq } from 'drizzle-orm';
import {
   cancelOrders,
   recordOrders,
   restoreOrders,
} from '../application/move-orders';
import { getOrders } from '../services/get-orders';

/** For ids that don't exist. */
const nothing: Omit<RecordingCopy, 'orderId'> = {
   documentType: 'RECEIPT',
   paymentType: 'PREPAID',
   total: 0,
   positions: [],
};

/** Records the orders as they are now. */
const recordIds = async (tx: Tx, ids: Array<string>) => {
   const copies = (await getOrders(tx, ids)).map((o) => recordingCopyOf(o));

   return recordOrders(
      tx,
      ids.map((orderId) => ({
         ...nothing,
         ...copies.find((copy) => copy.orderId === orderId),
         orderId,
      })),
   );
};

const moves = {
   record: recordIds,
   cancel: cancelOrders,
   restore: restoreOrders,
};

const run = (move: OrderMove, ids: Array<string>) =>
   db.transaction((tx) => moves[move](tx, ids));

const stored = async (id: string) => {
   const [order] = await db
      .select()
      .from(ordersTable)
      .where(eq(ordersTable.id, id));
   return order;
};

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const seedStatus = (status: OrderStatus) =>
   seedOrder(channelId, {
      externalId: newId(),
      status,
      recordedAt: status === 'RECORDED' ? new Date() : null,
      cancelledAt: status === 'CANCELLED' ? new Date() : null,
      cancelledBy: status === 'CANCELLED' ? 'STAFF' : null,
   });

describe('order moves', () => {
   it('records a pending order', async () => {
      const { id } = await seedOrder(channelId);
      await run('record', [id]);

      expect(await stored(id)).toMatchObject({
         status: 'RECORDED',
         recordedAt: expect.any(Date),
      });
   });

   it('restores a cancelled order, remembering the channel did', async () => {
      const sourceCancelledAt = new Date('2026-12-20T10:00:00Z');
      const { id } = await seedOrder(channelId, {
         buyerCancellation: 'COUNTED',
         sourceCancelledAt,
      });

      await run('cancel', [id]);
      expect(await stored(id)).toMatchObject({
         status: 'CANCELLED',
         cancelledAt: expect.any(Date),
         cancelledBy: 'STAFF',
      });

      await run('restore', [id]);
      expect(await stored(id)).toMatchObject({
         status: 'PENDING',
         cancelledAt: null,
         sourceCancelledAt,
      });
   });

   it('follows the same rules as canMoveOrder()', async () => {
      for (const status of ['PENDING', 'RECORDED', 'CANCELLED'] as const) {
         for (const move of ['record', 'cancel', 'restore'] as const) {
            const { id } = await seedStatus(status);
            const allowed = await run(move, [id]).then(
               () => true,
               () => false,
            );

            expect({ status, move, allowed }).toEqual({
               status,
               move,
               // save-channel-orders.test.ts covers the rest.
               allowed:
                  isMoveDone(status, move) ||
                  canMoveOrder(
                     {
                        status,
                        fulfillment: null,
                        shipments: [],
                        importFailure: null,
                     },
                     move,
                  ),
            });
         }
      }
   });

   it('moves no orders when one is refused, and names it', async () => {
      const pending = await seedOrder(channelId, { externalId: 'good' });
      const cancelled = await seedOrder(channelId, {
         externalId: 'bad',
         status: 'CANCELLED',
         cancelledAt: new Date(),
         cancelledBy: 'STAFF',
      });

      await expect(run('record', [pending.id, cancelled.id])).rejects.toThrow(
         "Can't record orders: bad (CANCELLED).",
      );
      expect((await stored(pending.id)).status).toBe('PENDING');
   });

   it('refuses ids that do not exist', async () => {
      const id = newId();

      await expect(run('cancel', [id])).rejects.toMatchObject({
         code: 'INVALID_REFERENCE',
      });
   });

   it('accepts the same id twice', async () => {
      const { id } = await seedOrder(channelId);

      expect(await run('record', [id, id])).toHaveLength(1);
   });

   it('leaves an order that already made the move as it is', async () => {
      const done = await seedStatus('RECORDED');
      const pending = await seedOrder(channelId);
      const orders = await run('record', [done.id, pending.id]);

      expect(orders.sort()).toEqual(
         [done.id, pending.id].sort(),
      );
      expect(await stored(done.id)).toEqual(done);
   });

   it('records an order once in two simultaneous calls', async () => {
      const { id } = await seedOrder(channelId);
      const recordAndRead = async () => {
         await run('record', [id]);
         return (await stored(id)).recordedAt;
      };
      const [first, second] = await Promise.all([
         recordAndRead(),
         recordAndRead(),
      ]);

      expect(first).toBeInstanceOf(Date);
      expect(second).toEqual(first);
   });
});
