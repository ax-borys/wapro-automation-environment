import { db, newId, ordersTable } from '@wae/db';
import type { OrderMove, OrderState } from '@wae/kernel';
import { canMoveOrder } from '@wae/kernel';
import { seedChannel, seedOrder } from '@wae/test';
import { eq } from 'drizzle-orm';
import {
   cancelOrders,
   recordOrders,
   restoreOrders,
} from '../application/move-orders';

const moves = {
   record: recordOrders,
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

const seedState = ({ status, attentionReason }: OrderState) =>
   seedOrder(channelId, {
      externalId: newId(),
      status,
      attentionReason,
      recordedAt: status === 'RECORDED' ? new Date() : null,
      cancelledAt: status === 'CANCELLED' ? new Date() : null,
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

   it('restores a cancelled order and remembers that the channel cancelled it', async () => {
      const sourceCancelledAt = new Date('2026-12-20T10:00:00Z');
      const { id } = await seedOrder(channelId, { sourceCancelledAt });

      await run('cancel', [id]);
      expect(await stored(id)).toMatchObject({
         status: 'CANCELLED',
         cancelledAt: expect.any(Date),
      });

      await run('restore', [id]);
      expect(await stored(id)).toMatchObject({
         status: 'PENDING',
         cancelledAt: null,
         sourceCancelledAt,
      });
   });

   it('follows the same rules as canMoveOrder()', async () => {
      const statuses = ['PENDING', 'RECORDED', 'CANCELLED'] as const;
      const reasons = [null, 'CHANGED_AFTER_RECORDING'] as const;

      for (const status of statuses) {
         for (const attentionReason of reasons) {
            for (const move of ['record', 'cancel', 'restore'] as const) {
               const state = { status, attentionReason };
               const { id } = await seedState(state);
               const allowed = await run(move, [id]).then(
                  () => true,
                  () => false,
               );

               expect({ ...state, move, allowed }).toEqual({
                  ...state,
                  move,
                  allowed: canMoveOrder(state, move),
               });
            }
         }
      }
   });

   it('moves none of the orders when one is refused, and names it', async () => {
      const pending = await seedOrder(channelId, { externalId: 'good' });
      const recorded = await seedOrder(channelId, {
         externalId: 'bad',
         status: 'RECORDED',
         recordedAt: new Date(),
      });

      await expect(run('record', [pending.id, recorded.id])).rejects.toThrow(
         "Can't record orders: bad (RECORDED).",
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

   it('lets only one of two simultaneous calls record an order', async () => {
      const { id } = await seedOrder(channelId);
      const results = await Promise.allSettled([
         run('record', [id]),
         run('record', [id]),
      ]);

      const recorded = results.filter(
         (result) => result.status === 'fulfilled',
      );

      expect(recorded).toHaveLength(1);
   });
});
