import { db } from '@wae/db';
import {
   isCancelledAfterShipping,
   isRefundNeeded,
   refundNeededQuantity,
} from '@wae/kernel';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import {
   cancelOrders,
   getWorklist,
   markTrackingNumbers,
   ordersToPush,
   restoreItems,
   restoreItemsInputSchema,
   restoreOrders,
   setReturnedItems,
} from '../index';
import * as v from 'valibot';
import {
   channelOrder,
   later,
   mug,
   parcel,
   record,
   refund,
   save,
   spoon,
   storedOrder,
   trackedRows,
   withoutUpdatedAt,
} from './fixtures';

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

/** A pull where the channel has this many mugs and spoons left. */
const pullLeft = (
   minute: number,
   [mugs, spoons]: [number, number],
   shipments: Array<ReturnType<typeof parcel>> = [],
) =>
   save(channelId, [
      channelOrder({
         sourceUpdatedAt: later(minute),
         shipments,
         cancelledAt: mugs + spoons === 0 ? later(minute) : null,
         positions: [
            { ...mug, quantity: mugs },
            { ...spoon, quantity: spoons },
         ],
      }),
   ]);

/** Restores by the position's place: 0 = mug, 1 = spoon, 2 = delivery. */
const restore = async (index: number, quantity: number) => {
   const { positions } = await storedOrder();

   await db.transaction((tx) =>
      restoreItems(tx, { positionId: positions[index].id, quantity }),
   );
};

/** The channel removed everything, so staff restore the order itself first. */
const restoreOrder = async () => {
   const { id } = await storedOrder();

   await db.transaction((tx) => restoreOrders(tx, [id]));
};

const mugCounts = async () => {
   const [position] = (await storedOrder()).positions;

   return [position.removedQuantity, position.restoredQuantity];
};

/** The shipping statuses the channel still has to be told. */
const statusesToPush = async () =>
   (await db.transaction((tx) => ordersToPush(tx, { channelId }))).map(
      ({ push }) => push.status,
   );

describe('restoreItems()', () => {
   it('gives removed items back, with their price', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [0, 1]);
      expect((await storedOrder()).total).toBe(1499);

      await restore(0, 1);

      expect(await mugCounts()).toEqual([1, 1]);
      expect((await storedOrder()).total).toBe(3299);
   });

   it('ships an order again that had no items left', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [0, 0]);
      expect((await storedOrder()).status).toBe('CANCELLED');

      await restoreOrder();
      await restore(0, 2);
      await pullLeft(1, [0, 0]);

      expect((await storedOrder()).status).toBe('PENDING');
      expect((await storedOrder()).fulfillment).toMatchObject({
         status: 'PENDING',
         cancelledAt: null,
      });
   });

   it('keeps them restored in later pulls', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      await restore(0, 1);
      await pullLeft(2, [1, 1]);

      expect(await mugCounts()).toEqual([0, 1]);
      expect((await storedOrder()).total).toBe(5099);

      // Removing another one doesn't take the restored one away.
      await pullLeft(3, [0, 1]);
      expect(await mugCounts()).toEqual([1, 1]);

      // The channel has them all again: there's nothing left to restore.
      await pullLeft(4, [2, 1]);
      expect(await mugCounts()).toEqual([0, 0]);
      expect((await storedOrder()).total).toBe(5099);
   });

   it('keeps an item the channel no longer lists at all', async () => {
      await pullLeft(0, [2, 1]);
      const onlySpoon = channelOrder({
         sourceUpdatedAt: later(1),
         positions: [spoon],
      });
      await save(channelId, [onlySpoon]);
      await restore(0, 2);
      await save(channelId, [onlySpoon]);

      expect(await mugCounts()).toEqual([0, 2]);
   });

   it('refunds only what is removed after recording', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      await restore(0, 1);
      const { id } = await storedOrder();
      await record(id);

      await pullLeft(2, [1, 1]);
      expect(await storedOrder()).toMatchObject({
         status: 'RECORDED',
         refunds: [],
      });

      // Staff kept the mug before the whole order was cancelled: they have to
      // decide about it again.
      await pullLeft(3, [0, 0]);
      const order = await storedOrder();

      expect(order).toMatchObject({ status: 'RECORDED', refunds: [] });
      expect(isRefundNeeded(order)).toBe(true);
      expect(order.positions.map((p) => refundNeededQuantity(order, p))).toEqual([
         2, 1, 0,
      ]);
      expect(await mugCounts()).toEqual([0, 0]);
   });

   it('lets staff refund a restored item before it is sent', async () => {
      await pullLeft(0, [1, 1]);
      await pullLeft(1, [0, 1]);
      await restore(0, 1);
      const { id, positions } = await storedOrder();
      await record(id);
      await db.transaction((tx) =>
         refund(tx, {
            id: newId(),
            orderId: id,
            positionId: positions[0].id,
            amount: 1800,
            quantity: 1,
         }),
      );

      expect(await mugCounts()).toEqual([1, 0]);

      // The refund isn't made again by the next pull.
      await pullLeft(2, [0, 1]);
      expect((await storedOrder()).refunds).toHaveLength(1);
   });

   it('changes nothing when repeated, and can be undone', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      const before = withoutUpdatedAt(await storedOrder());
      await restore(0, 1);
      const restored = withoutUpdatedAt(await storedOrder());
      await restore(0, 1);

      expect(withoutUpdatedAt(await storedOrder())).toBe(restored);

      await restore(0, 0);
      expect(withoutUpdatedAt(await storedOrder())).toBe(before);
   });

   it('tells the channel only when the shipping status changes', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      await restore(0, 1);
      expect(await statusesToPush()).toEqual([]);

      await restore(0, 0);
      await pullLeft(2, [0, 0]);
      await restoreOrder();
      await restore(0, 1);
      expect(await statusesToPush()).toEqual(['PENDING']);
   });

   it('refuses more items than were removed', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);

      await expect(restore(0, 2)).rejects.toThrow('At most 1');
      await expect(restore(2, 1)).rejects.toThrow('At most 0');
   });

   it('refuses while the order is cancelled', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      const { id } = await storedOrder();
      await db.transaction((tx) => cancelOrders(tx, [id]));
      await expect(restore(0, 1)).rejects.toThrow('Restore it first');
   });

   it('refuses items that are not on the receipt', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      await record((await storedOrder()).id);

      await expect(restore(0, 1)).rejects.toThrow('At most 0');
   });

   it('keeps items that came back when it is undone', async () => {
      const shipments = [parcel()];
      await pullLeft(0, [2, 1], shipments);
      await pullLeft(1, [1, 1], shipments);
      await restore(0, 1);
      const { positions } = await storedOrder();
      await db.transaction((tx) =>
         setReturnedItems(tx, {
            positions: [{ positionId: positions[0].id, quantity: 2 }],
         }),
      );

      await restore(0, 0);
      expect(await mugCounts()).toEqual([0, 0]);
      expect((await storedOrder()).fulfillment?.status).toBe(
         'PARTIALLY_RETURNED',
      );
   });

   it('finds no position with an unknown id', async () => {
      await expect(
         db.transaction((tx) =>
            restoreItems(tx, { positionId: newId(), quantity: 1 }),
         ),
      ).rejects.toThrow('no position');
   });
});

it.each([-1, 0.5, '1'])('does not accept %s as a quantity', (quantity) => {
   const input = { positionId: newId(), quantity };

   expect(v.safeParse(restoreItemsInputSchema, input).success).toBe(false);
});

const markParcel = async (marked: boolean) => {
   const ids = (await storedOrder()).shipments.flatMap((s) =>
      s.trackingNumbers.map((n) => n.id),
   );

   await db.transaction((tx) => markTrackingNumbers(tx, { ids, marked }));
};

const shipments = [parcel()];

describe('items cancelled on the channel that a parcel holds', () => {
   it('stay in the order until the parcel is marked invalid', async () => {
      await pullLeft(0, [2, 1], shipments);
      await pullLeft(1, [1, 1], shipments);
      const order = await storedOrder();

      expect(await mugCounts()).toEqual([0, 0]);
      expect(order.total).toBe(5099);
      expect(order.positions.map((p) => refundNeededQuantity(order, p))).toEqual([
         1, 0, 0,
      ]);

      await markParcel(true);
      expect(await mugCounts()).toEqual([1, 0]);
      expect((await storedOrder()).total).toBe(3299);
   });

   it('are recorded, and need a refund with the delivery', async () => {
      await pullLeft(0, [2, 1], shipments);
      await pullLeft(1, [0, 0], shipments);
      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'PENDING',
         total: 5099,
         fulfillment: { status: 'SHIPPED' },
      });
      expect(isCancelledAfterShipping(order)).toBe(true);

      await record(order.id);
      const recorded = await storedOrder();
      expect(recorded.positions.map((p) => p.chargedQuantity)).toEqual([
         2, 1, 1,
      ]);
      expect(isRefundNeeded(recorded)).toBe(true);
   });

   it('let staff cancel once the parcel is marked, and are back when it is valid again', async () => {
      await pullLeft(0, [2, 1], shipments);
      await pullLeft(1, [0, 0], shipments);
      const { id } = await storedOrder();
      const cancel = () => db.transaction((tx) => cancelOrders(tx, [id]));

      await expect(cancel()).rejects.toThrow('SHIPPED');
      await markParcel(true);
      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         fulfillment: { status: 'CANCELLED' },
      });

      await markParcel(false);
      expect(await storedOrder()).toMatchObject({
         total: 5099,
         fulfillment: { status: 'SHIPPED' },
      });

      await markParcel(true);
      await cancel();
      expect((await storedOrder()).status).toBe('CANCELLED');
   });

   it('can be restored, and removed again once nothing holds them', async () => {
      await pullLeft(0, [2, 1], shipments);
      await pullLeft(1, [1, 1], shipments);
      await restore(0, 1);
      expect(await mugCounts()).toEqual([0, 1]);
      const kept = await storedOrder();
      expect(
         kept.positions.some((p) => refundNeededQuantity(kept, p) > 0),
      ).toBe(false);

      await markParcel(true);
      expect(await mugCounts()).toEqual([0, 1]);
      await restore(0, 0);
      expect(await mugCounts()).toEqual([1, 0]);
   });

   it('were removed before a parcel was sent without them', async () => {
      await pullLeft(0, [2, 1]);
      await pullLeft(1, [1, 1]);
      await pullLeft(2, [1, 1], shipments);

      expect(await mugCounts()).toEqual([1, 0]);
      expect((await storedOrder()).fulfillment?.status).toBe('SHIPPED');
   });
});

/** Refunds by the position's place, at the full price. */
const refundItems = async (index: number, quantity: number) => {
   const { id, positions } = await storedOrder();

   await db.transaction((tx) =>
      refund(tx, {
         id: newId(),
         orderId: id,
         positionId: positions[index].id,
         amount: positions[index].unitPrice * quantity,
         quantity,
      }),
   );
};
const recorded = async (shipments: Array<ReturnType<typeof parcel>> = []) => {
   await pullLeft(0, [2, 1], shipments);
   await record((await storedOrder()).id);
};
const shipping = async () => (await storedOrder()).fulfillment?.status;

describe('items of a recorded order', () => {
   it('stay when the channel cancels them, until staff refund', async () => {
      await recorded();
      await pullLeft(1, [0, 0]);

      expect(await mugCounts()).toEqual([0, 0]);
      expect(await shipping()).toBe('PENDING');
      expect(isRefundNeeded(await storedOrder())).toBe(true);

      await refundItems(0, 2);
      await refundItems(1, 1);
      expect(await mugCounts()).toEqual([2, 0]);
      expect(await shipping()).toBe('CANCELLED');
      expect(isRefundNeeded(await storedOrder())).toBe(false);
   });

   it('can be kept instead of refunded', async () => {
      await recorded();
      await pullLeft(1, [1, 1]);
      await restore(0, 1);

      expect(isRefundNeeded(await storedOrder())).toBe(false);
      await pullLeft(2, [1, 1]);
      expect(await mugCounts()).toEqual([0, 1]);

      await restore(0, 0);
      expect(isRefundNeeded(await storedOrder())).toBe(true);
   });

   it('can be restored after a refund, and removed again', async () => {
      await recorded();
      await refundItems(0, 2);
      await refundItems(1, 1);
      await refundItems(2, 1);
      expect(await storedOrder()).toMatchObject({
         status: 'REFUNDED',
         fulfillment: { status: 'CANCELLED' },
      });

      await restore(0, 1);
      expect(await mugCounts()).toEqual([1, 1]);
      expect(await storedOrder()).toMatchObject({
         status: 'REFUNDED',
         total: 5099,
         fulfillment: { status: 'PENDING' },
      });
      expect(await statusesToPush()).toEqual(['PENDING']);
      // It has to be sent, so staff see it and WAE follows its parcel.
      expect(await trackedRows()).toHaveLength(1);
      expect(
         await db.transaction((tx) =>
            getWorklist(tx, { finishedSince: later(60 * 24 * 365) }),
         ),
      ).toHaveLength(1);

      await restore(0, 0);
      expect(await mugCounts()).toEqual([2, 0]);
      expect(await shipping()).toBe('CANCELLED');
      expect(await trackedRows()).toEqual([]);
   });

   it('leave when the parcel of refunded ones is marked', async () => {
      await recorded(shipments);
      await refundItems(0, 2);
      const { positions } = await storedOrder();
      const mugId = positions[0].id;

      expect(positions[0]).toMatchObject({
         returnedQuantity: 2,
         removedQuantity: 0,
      });
      await expect(markParcel(true)).rejects.toThrow('returned');

      // They never came back: the courier never had the parcel.
      await db.transaction((tx) =>
         setReturnedItems(tx, {
            positions: [{ positionId: mugId, quantity: 0 }],
         }),
      );
      expect(await shipping()).toBe('SHIPPED');
      await markParcel(true);

      expect(await mugCounts()).toEqual([2, 0]);
      // The spoon wasn't refunded, so it still has to be sent.
      expect(await shipping()).toBe('PENDING');
      await expect(
         db.transaction((tx) =>
            setReturnedItems(tx, {
               positions: [{ positionId: mugId, quantity: 1 }],
            }),
         ),
      ).rejects.toThrow('At most 0');
   });
});
