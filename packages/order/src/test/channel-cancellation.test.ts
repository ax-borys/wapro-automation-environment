import {
   db,
   ordersTable,
   trackingNumbersTable,
} from '@wae/db';
import {
   isCancelledAfterShipping,
   isCancelledAndRefunded,
   isRefundNeeded,
   refundNeededQuantity,
} from '@wae/kernel';
import type { ChannelOrder } from '@wae/contract';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import {
   cancelOrders,
   markTrackingNumbers,
   ordersToPush,
   refundOrder,
   restoreItems,
   restoreOrders,
   savePushedOrders,
} from '../index';
import {
   T0,
   channelOrder,
   later,
   numbersOf,
   parcel,
   record,
   save,
   spoon,
   storedOrder,
   withoutUpdatedAt,
} from './fixtures';

const DAY = 24 * 60 * 60 * 1000;

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const pull = (order: unknown) => save(channelId, [order]);

/** The order with a total that doesn't match its positions. */
const failing = (order: ChannelOrder) => ({ ...order, total: 1 });

const cancellations: Array<[string, Partial<ChannelOrder>]> = [
   ['the seller', { fulfillmentStatus: 'CANCELLED' }],
   ['the buyer', { cancelledAt: T0 }],
];
const [[, bySeller], [, byBuyer]] = cancellations;

const shipped = (overrides: Partial<ChannelOrder> = {}) =>
   channelOrder({ shipments: [parcel()], ...overrides });

const trackingNumber = async () => (await numbersOf()).get('TRACK-1');

const cancelByStaff = async () => {
   const { id } = await storedOrder();
   await db.transaction((tx) => cancelOrders(tx, [id]));
};

const restoreByStaff = async () => {
   const { id } = await storedOrder();
   await db.transaction((tx) => restoreOrders(tx, [id]));
};

const markByStaff = async () => {
   const ids = [...(await numbersOf()).values()].map(({ id }) => id);
   await db.transaction((tx) =>
      markTrackingNumbers(tx, { ids, marked: true }),
   );
};

/** Sets how many mugs and spoons staff keep. */
const keep = async (...quantities: [number, number]) => {
   const { positions } = await storedOrder();

   for (const [index, quantity] of quantities.entries()) {
      await db.transaction((tx) =>
         restoreItems(tx, { positionId: positions[index].id, quantity }),
      );
   }
};

const expectShipped = async () => {
   expect(await storedOrder()).toMatchObject({
      status: 'PENDING',
      fulfillment: { status: 'SHIPPED' },
   });
   expect(await trackingNumber()).toMatchObject({
      markedAt: null,
      markedBy: null,
   });
};

const expectCancelledAndMarked = async () => {
   expect((await storedOrder()).status).toBe('CANCELLED');
   expect((await trackingNumber())?.markedBy).toBe('CHANNEL');
};

describe('marks from a cancellation', () => {
   describe.each(cancellations)('by %s', (_, cancelled) => {
      it('are not kept when it is undone before the parcel is seen', async () => {
         await pull(channelOrder());
         await pull(channelOrder(cancelled));
         expect((await storedOrder()).status).toBe('CANCELLED');

         await pull(shipped());
         await expectShipped();
      });

      it('end with it when the parcel was seen before', async () => {
         await pull(channelOrder());
         await pull(channelOrder(cancelled));
         await pull(shipped(cancelled));
         await expectCancelledAndMarked();

         await pull(shipped());
         await expectShipped();
      });
   });

   it('end with it although the order data fails the checks', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await pull(failing(shipped()));

      await expectShipped();
   });

   it('stay when the cancellation window is over', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await db
         .update(ordersTable)
         .set({ cancelledAt: new Date(Date.now() - 2 * DAY) });
      await pull(shipped());

      await expectCancelledAndMarked();
   });

   it('stay when staff cancelled the order', async () => {
      await pull(channelOrder());
      await cancelByStaff();
      await pull(channelOrder(bySeller));
      await pull(shipped());

      await expectCancelledAndMarked();
   });

   it('stay when staff marked the number as well', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await pull(shipped(bySeller));
      // Staff can only mark numbers of an order that isn't cancelled.
      await restoreByStaff();
      await markByStaff();
      await pull(shipped());

      expect((await trackingNumber())?.markedBy).toBe('STAFF');
   });

   it('stay when the number is gone from the channel', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await pull(shipped(bySeller));
      await pull(channelOrder());

      expect((await storedOrder()).status).toBe('PENDING');
      expect(await trackingNumber()).toMatchObject({
         onChannel: false,
         markedBy: 'CHANNEL',
      });
   });

   it('end with it when the number was gone for a while', async () => {
      await pull(shipped());
      await pull(channelOrder(bySeller));
      await expectCancelledAndMarked();
      expect((await trackingNumber())?.onChannel).toBe(false);

      await pull(shipped(bySeller));
      await expectCancelledAndMarked();
      expect((await trackingNumber())?.onChannel).toBe(true);

      await pull(shipped());
      await expectShipped();
   });

   it('that were left on a pending order are taken off', async () => {
      await pull(shipped());
      await db
         .update(trackingNumbersTable)
         .set({ markedAt: new Date(), markedBy: 'CHANNEL' });
      await pull(shipped());

      await expectShipped();
   });

   it('stay on an order staff restored, until it is undone', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await pull(shipped(bySeller));
      await restoreByStaff();
      await pull(shipped(bySeller));

      expect((await storedOrder()).status).toBe('PENDING');
      expect((await trackingNumber())?.markedBy).toBe('CHANNEL');

      await pull(shipped());
      await expectShipped();
   });
});

/** Shipped, cancelled, items kept by staff, and the parcel marked by them. */
const overrule = async (
   cancelled: Partial<ChannelOrder>,
   kept: [number, number],
) => {
   await pull(shipped());
   await pull(shipped(cancelled));
   await keep(...kept);
   await markByStaff();
};

const expectAllKept = async () =>
   expect(await storedOrder()).toMatchObject({
      status: 'PENDING',
      total: 5099,
      positions: [
         { title: 'Mug', removedQuantity: 0, restoredQuantity: 2 },
         { title: 'Spoon', removedQuantity: 0, restoredQuantity: 1 },
         {},
      ],
      fulfillment: { status: 'PENDING' },
   });

describe('a cancellation staff overruled by restoring items', () => {
   it.each(cancellations)('by %s does not cancel the order', async (_, cancelled) => {
      await overrule(cancelled, [2, 1]);
      await pull(shipped(cancelled));
      await expectAllKept();
      const first = withoutUpdatedAt(await storedOrder());

      await pull(shipped(cancelled));
      await expectAllKept();
      expect(withoutUpdatedAt(await storedOrder())).toBe(first);
   });

   it('does not cancel it although the order data fails the checks', async () => {
      await overrule(byBuyer, [2, 1]);

      for (const _pull of [1, 2]) {
         await pull(failing(shipped(byBuyer)));
         await expectAllKept();
      }
   });

   it('removes only the items staff did not restore', async () => {
      await overrule(byBuyer, [2, 0]);

      for (const _pull of [1, 2]) {
         await pull(shipped(byBuyer));
         expect(await storedOrder()).toMatchObject({
            status: 'PENDING',
            total: 4599,
            positions: [
               { title: 'Mug', removedQuantity: 0 },
               { title: 'Spoon', removedQuantity: 1 },
               {},
            ],
         });
      }
   });

   it('gives nothing back when a pull lists the cancelled items again', async () => {
      await pull(channelOrder());
      await pull(channelOrder({ ...byBuyer, positions: [] }));
      await restoreByStaff();
      await keep(2, 0);
      await pull(channelOrder(byBuyer));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         total: 4599,
         positions: [
            { sourceQuantity: 0, removedQuantity: 0, restoredQuantity: 2 },
            { sourceQuantity: 0, removedQuantity: 1, restoredQuantity: 0 },
            {},
         ],
      });
   });

   it('cancels the order once staff undo the restoring', async () => {
      await overrule(byBuyer, [2, 1]);
      await pull(shipped(byBuyer));
      await keep(0, 0);
      await pull(shipped(byBuyer));

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
   });

   it('ends when it is taken back, so a later one counts', async () => {
      await overrule(byBuyer, [2, 1]);
      await pull(shipped(byBuyer));
      await pull(shipped());

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         total: 5099,
         positions: [{ removedQuantity: 0 }, { removedQuantity: 0 }, {}],
      });

      await pull(shipped(byBuyer));
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
   });

   it('is not one that comes after staff restored a removed item', async () => {
      await pull(channelOrder());
      await pull(channelOrder({ positions: [spoon] }));
      await keep(2, 0);
      await pull(channelOrder({ ...byBuyer, positions: [] }));

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
   });

   it('needs no refund once the order is recorded', async () => {
      await overrule(byBuyer, [2, 1]);
      await pull(shipped(byBuyer));
      await record((await storedOrder()).id);
      await pull(shipped(byBuyer));

      const order = await storedOrder();

      expect(order.status).toBe('RECORDED');
      expect(isRefundNeeded(order)).toBe(false);
   });
});

type Cancelled = Partial<ChannelOrder>;

const both: Cancelled = { ...byBuyer, ...bySeller };

const states = async () => {
   const { buyerCancellation, sellerCancellation } = await storedOrder();

   return [buyerCancellation, sellerCancellation];
};

const markPulled = async (order: ChannelOrder) => {
   await markByStaff();
   await pull(order);
};

/** Moves the cancellation to before the channel's window. */
const endWindow = () =>
   db
      .update(ordersTable)
      .set({ cancelledAt: new Date(Date.now() - 2 * DAY) });

/** The parcel as the channel shows it while it lists only these lines. */
const holding = (...lines: Array<string>): Cancelled => ({
   shipments: [parcel('TRACK-1', lines)],
});

const expectAllSent = async () => {
   await expectShipped();
   expect((await storedOrder()).shipments).toMatchObject([
      {
         held: [
            { title: 'Mug', quantity: 2 },
            { title: 'Spoon', quantity: 1 },
         ],
      },
   ]);
};

const expectCancelledByChannel = async () =>
   expect(await storedOrder()).toMatchObject({
      status: 'CANCELLED',
      cancelledBy: 'CHANNEL',
   });

const expectNothingRestored = async () =>
   expect((await storedOrder()).positions).toMatchObject([
      { restoredQuantity: 0 },
      { restoredQuantity: 0 },
      {},
   ]);

const quantitiesToRefund = async () => {
   const order = await storedOrder();

   return order.positions.map((p) => refundNeededQuantity(order, p));
};

/** A pull that changes nothing, whatever it shows. */
const expectSettled = async (order: ChannelOrder) => {
   const before = withoutUpdatedAt(await storedOrder());

   await pull(order);
   expect(withoutUpdatedAt(await storedOrder())).toBe(before);
};

describe('the parcel of an order whose cancellation is undone', () => {
   describe.each(cancellations)('by %s', (_, cancelled) => {
      describe.each([
         ['in good order data', (order: ChannelOrder) => order],
         ['in order data that fails the checks', failing],
      ])('%s', (__, sent) => {
         it.each([
            ['no items', holding()],
            ['only some items', holding('line-1')],
         ])('has all of them in the same pull, after %s', async (___, held) => {
            await pull(channelOrder());
            await pull(sent(channelOrder(cancelled)));
            await pull(sent(channelOrder({ ...cancelled, ...held })));
            await expectCancelledAndMarked();

            await pull(sent(shipped()));
            await expectAllSent();
         });

         it('has all of them when it came with the cancellation', async () => {
            await pull(channelOrder());
            await pull(sent(channelOrder({ ...cancelled, ...holding() })));
            await expectCancelledByChannel();

            await pull(sent(shipped()));
            await expectAllSent();
         });
      });
   });

   it('stays marked when the cancellation window is over', async () => {
      await pull(channelOrder());
      await pull(channelOrder(bySeller));
      await pull(channelOrder({ ...bySeller, ...holding() }));
      await endWindow();
      await pull(shipped());

      await expectCancelledAndMarked();
      expect(await states()).toEqual([null, null]);
   });

   it('stays marked when staff cancelled the order', async () => {
      await pull(channelOrder());
      await cancelByStaff();
      await pull(channelOrder({ ...bySeller, ...holding() }));
      await pull(shipped());

      await expectCancelledAndMarked();
   });
});

describe('a second cancellation, by the other party', () => {
   describe.each([
      ['the buyer after the seller', bySeller, byBuyer],
      ['the seller after the buyer', byBuyer, bySeller],
   ])('%s', (_, first, second) => {
      it('cancels an order staff went on with', async () => {
         await overrule(first, [2, 1]);
         await pull(shipped(first));
         await expectAllKept();

         await pull(shipped({ ...first, ...second }));
         await expectCancelledByChannel();
         expect(await states()).toEqual(['COUNTED', 'COUNTED']);
      });

      it('cancels it also when only that one is left', async () => {
         await overrule(first, [2, 1]);
         await pull(shipped(first));
         await pull(shipped(second));

         await expectCancelledByChannel();
      });
   });

   it('cancels an unsent order staff restored with its items', async () => {
      await pull(channelOrder());
      await pull(channelOrder({ ...byBuyer, positions: [] }));
      await restoreByStaff();
      await keep(2, 1);
      expect(await states()).toEqual(['OVERRULED', null]);

      await pull(channelOrder({ ...both, positions: [] }));
      await expectCancelledByChannel();
   });

   it('needs a new decision while the order is shipped', async () => {
      await pull(shipped());
      await pull(shipped(bySeller));
      await keep(2, 1);
      expect(isCancelledAfterShipping(await storedOrder())).toBe(false);

      await pull(shipped(both));
      const order = await storedOrder();

      expect(order.status).toBe('PENDING');
      expect(isCancelledAfterShipping(order)).toBe(true);
      expect(await states()).toEqual(['OPEN', 'OPEN']);
      await expectNothingRestored();
      await expectSettled(shipped(both));
   });

   it('can be overruled as well', async () => {
      await pull(shipped());
      await pull(shipped(bySeller));
      await keep(2, 1);
      await pull(shipped(both));
      await keep(2, 1);
      await markByStaff();

      for (const _pull of [1, 2]) {
         await pull(shipped(both));
         await expectAllKept();
         expect(await states()).toEqual(['OVERRULED', 'OVERRULED']);
      }
   });

   it('needs a refund once the shipped order is recorded', async () => {
      await pull(shipped());
      await pull(shipped(bySeller));
      await keep(2, 1);
      await pull(shipped(both));
      await record((await storedOrder()).id);

      expect(await quantitiesToRefund()).toEqual([2, 1, 0]);
   });

   it('needs a refund after recording, though staff kept the items', async () => {
      await pull(channelOrder());
      await record((await storedOrder()).id);
      await pull(channelOrder(bySeller));
      expect(await quantitiesToRefund()).toEqual([2, 1, 0]);
      await keep(2, 1);
      await pull(channelOrder(bySeller));
      expect(isRefundNeeded(await storedOrder())).toBe(false);

      await pull(channelOrder(both));
      expect(await quantitiesToRefund()).toEqual([2, 1, 0]);
      await expectSettled(channelOrder(both));
   });
});

describe('what became of a cancellation', () => {
   it('is new after staff restored an item removed before it', async () => {
      const everything = shipped({
         ...byBuyer,
         positions: [],
         ...holding(),
      });

      await pull(shipped());
      await pull(shipped({ positions: [spoon], ...holding('line-2') }));
      await keep(2, 0);
      expect(await states()).toEqual([null, null]);

      await pull(everything);
      expect(isCancelledAfterShipping(await storedOrder())).toBe(true);

      await markPulled(everything);
      await expectCancelledByChannel();
   });

   it('stays when staff restore an item while the channel has others', async () => {
      await pull(channelOrder(byBuyer));
      await restoreByStaff();
      await pull(channelOrder({ ...byBuyer, positions: [spoon] }));
      await keep(2, 0);

      expect(await states()).toEqual(['COUNTED', null]);
   });

   it.each(cancellations)(
      'by %s is open again when staff undo the restoring',
      async (_, cancelled) => {
         await pull(shipped());
         await pull(shipped(cancelled));
         await keep(2, 1);
         await pull(shipped(cancelled));
         expect(isCancelledAfterShipping(await storedOrder())).toBe(false);

         // One item is still restored, so staff still go on with the order.
         await keep(2, 0);
         expect(await states()).toContain('OVERRULED');

         await keep(0, 0);
         expect(await states()).toContain('OPEN');
         await pull(shipped(cancelled));

         const order = await storedOrder();
         expect(order.status).toBe('PENDING');
         expect(isCancelledAfterShipping(order)).toBe(true);
      },
   );

   it('is counted once staff cancelled the order after it', async () => {
      await pull(shipped());
      await pull(shipped(bySeller));
      expect(await states()).toEqual([null, 'OPEN']);

      await markByStaff();
      await cancelByStaff();
      expect(await states()).toEqual([null, 'COUNTED']);

      await restoreByStaff();
      await pull(shipped(bySeller));
      expect((await storedOrder()).status).toBe('PENDING');
      expect(await states()).toEqual([null, 'COUNTED']);
   });

   it('leaves the status last seen while staff go on with the order', async () => {
      await pull(shipped({ fulfillmentStatus: 'READY' }));
      await pull(shipped(bySeller));
      await keep(2, 1);
      await markPulled(shipped(bySeller));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         sellerCancellation: 'OVERRULED',
         fulfillment: { status: 'READY', channelStatus: 'READY' },
      });
   });

   it('keeps the first date, though every pull brings a later one', async () => {
      await pull(shipped());
      await pull(shipped({ cancelledAt: T0 }));
      await pull(shipped({ cancelledAt: later(5) }));

      expect(await storedOrder()).toMatchObject({
         buyerCancellation: 'OPEN',
         sourceCancelledAt: T0,
      });
   });

   it('says why items that staff restored after a refund are gone again', async () => {
      await pull(channelOrder());
      const { id: orderId, positions } = await storedOrder();
      await record(orderId);
      await db.transaction((tx) =>
         refundOrder(tx, {
            orderId,
            refunds: positions.map(({ id, unitPrice, quantity }) => ({
               id: newId(),
               positionId: id,
               amount: unitPrice * quantity,
               quantity,
            })),
         }),
      );
      expect(isCancelledAndRefunded(await storedOrder())).toBe(false);

      await keep(2, 1);
      await pull(channelOrder(byBuyer));
      expect(await storedOrder()).toMatchObject({
         status: 'REFUNDED',
         buyerCancellation: 'OPEN',
         fulfillment: { status: 'CANCELLED' },
      });
      await expectNothingRestored();
      expect(isRefundNeeded(await storedOrder())).toBe(false);
      expect(isCancelledAndRefunded(await storedOrder())).toBe(true);

      await keep(2, 1);
      expect(isCancelledAndRefunded(await storedOrder())).toBe(false);
   });

   it('is forgotten when it is taken back', async () => {
      await overrule(byBuyer, [2, 1]);
      await pull(shipped(byBuyer));
      await pull(shipped());

      expect(await states()).toEqual([null, null]);
      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         sourceCancelledAt: null,
         total: 5099,
      });

      await pull(shipped(byBuyer));
      await expectCancelledByChannel();
   });

   it('is forgotten alone when the other party still cancels', async () => {
      await pull(shipped());
      await pull(shipped(both));
      expect(await storedOrder()).toMatchObject({
         buyerCancellation: 'OPEN',
         sourceCancelledAt: T0,
         sellerCancellation: 'OPEN',
      });

      await pull(shipped(bySeller));
      expect(await storedOrder()).toMatchObject({
         buyerCancellation: null,
         sourceCancelledAt: null,
         sellerCancellation: 'OPEN',
      });
   });
});

/** Sends what staff changed, and the channel accepts it. */
const push = (status: 'CANCELLED' | 'PENDING' | 'SHIPPED') =>
   db.transaction(async (tx) => {
      const sent = await ordersToPush(tx, { channelId });

      expect(sent.map((order) => order.push.status)).toEqual([status]);
      await savePushedOrders(tx, {
         sent,
         pushed: [{ externalId: 'order-1', status, addedTrackingNumbers: [] }],
         failures: [],
      });
   });

describe('a push the channel accepted', () => {
   it('makes our own cancellation one that counted', async () => {
      await pull(channelOrder());
      await cancelByStaff();
      await push('CANCELLED');
      expect(await states()).toEqual([null, 'COUNTED']);

      await restoreByStaff();
      await pull(channelOrder(bySeller));
      expect((await storedOrder()).status).toBe('PENDING');
      expect(await states()).toEqual([null, 'COUNTED']);
   });

   it("takes the seller's cancellation back with a status before shipping", async () => {
      await overrule(both, [2, 1]);
      expect(await states()).toEqual(['OVERRULED', 'OVERRULED']);
      await push('PENDING');

      expect(await states()).toEqual(['OVERRULED', null]);
   });

   it('leaves it to the next pull when the order is shipped', async () => {
      await overrule(bySeller, [2, 1]);
      const ids = [...(await numbersOf()).values()].map(({ id }) => id);
      await db.transaction((tx) =>
         markTrackingNumbers(tx, { ids, marked: false }),
      );
      await push('SHIPPED');

      expect(await states()).toEqual([null, 'OVERRULED']);
   });
});
