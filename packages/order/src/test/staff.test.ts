import {
   channelsTable,
   db,
   importFailuresTable,
   trackedOrdersTable,
} from '@wae/db';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import {
   cancelOrders,
   changeRequiredDocumentType,
   changeShippingStatus,
   dismissFailure,
   markTrackingNumbers,
   ordersToPush,
   ordersToTrack,
   refundOrder,
   restoreOrders,
   savePushedOrders,
   setDelivered,
   setDismissWindow,
   setReturnedItems,
   setTrackingWindow,
} from '../index';
import { settleOrder } from '../services/settle-order';
import {
   channelOrder,
   failureRows,
   later,
   parcel,
   record,
   refund,
   save,
   storedOrder,
   trackedRows,
   withoutUpdatedAt,
} from './fixtures';

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const pull = (...orders: Array<unknown>) => save(channelId, orders);
const run = <T>(fn: Parameters<typeof db.transaction<T>>[0]) =>
   db.transaction(fn);

/** A saved order and the ids staff work with. */
const savedOrder = async (shipped = true) => {
   await pull(channelOrder({ shipments: shipped ? [parcel()] : [] }));
   const order = await storedOrder();

   return {
      order,
      mug: order.positions[0],
      spoon: order.positions[1],
      delivery: order.positions[2],
      numberIds: order.shipments.flatMap((s) =>
         s.trackingNumbers.map((n) => n.id),
      ),
   };
};

const recordedOrder = async (shipped = true) => {
   const saved = await savedOrder(shipped);
   await record(saved.order.id);
   return saved;
};

/** What the API's next push would send. */
const toPush = () => run((tx) => ordersToPush(tx, { channelId }));

type Answer = Omit<Parameters<typeof savePushedOrders>[1], 'sent'>;

/** Saves the channel's answer to a push that sent the given orders. */
const answered = (
   sent: Awaited<ReturnType<typeof toPush>>,
   answer: Partial<Answer>,
) =>
   run((tx) =>
      savePushedOrders(tx, { pushed: [], failures: [], ...answer, sent }),
   );

const accepted = (status: Answer['pushed'][number]['status']) => ({
   pushed: [{ externalId: 'order-1', status }],
});

const shipping = async () => (await storedOrder()).fulfillment?.status;

describe('cancelling', () => {
   it('refuses an order that is handed over', async () => {
      const { order } = await savedOrder();

      await expect(run((tx) => cancelOrders(tx, [order.id]))).rejects.toThrow(
         "Can't cancel orders: order-1 (PENDING, SHIPPED).",
      );
   });

   it('stops tracking a cancelled order, and tells the channel', async () => {
      const { order } = await savedOrder(false);
      await run((tx) => cancelOrders(tx, [order.id]));

      expect(await trackedRows()).toEqual([]);
      expect(await toPush()).toEqual([
         {
            orderId: order.id,
            pushNeededAt: expect.any(Date),
            push: {
               externalId: 'order-1',
               status: 'CANCELLED',
               invalidTrackingNumbers: [],
               validTrackingNumbers: [],
            },
         },
      ]);
   });
});

describe('tracking numbers', () => {
   it('falls back to PENDING when staff mark every number', async () => {
      const { order, numberIds } = await savedOrder();
      const changed = await run((tx) =>
         markTrackingNumbers(tx, { ids: numberIds, marked: true }),
      );

      expect(changed).toEqual([order.id]);
      expect(await shipping()).toBe('PENDING');
      expect(await toPush()).toMatchObject([
         { push: { status: 'PENDING', invalidTrackingNumbers: ['TRACK-1'] } },
      ]);

      await run((tx) =>
         markTrackingNumbers(tx, { ids: numberIds, marked: false }),
      );
      expect(await shipping()).toBe('SHIPPED');

      const again = await toPush();

      expect(again).toMatchObject([
         { push: { status: 'SHIPPED', validTrackingNumbers: ['TRACK-1'] } },
      ]);

      // Not a status the channel sets, so it isn't "last seen".
      await answered(again, accepted('SHIPPED'));
      expect(await toPush()).toEqual([]);
      expect((await storedOrder()).fulfillment?.channelStatus).toBe('PENDING');
   });

   it('refuses while the order is cancelled', async () => {
      const { order, numberIds } = await savedOrder();
      await run((tx) =>
         markTrackingNumbers(tx, { ids: numberIds, marked: true }),
      );
      await run((tx) => cancelOrders(tx, [order.id]));

      await expect(
         run((tx) =>
            markTrackingNumbers(tx, { ids: numberIds, marked: false }),
         ),
      ).rejects.toThrow('Restore it first');
   });

   it('refuses once the items came back', async () => {
      const { mug, numberIds } = await savedOrder();
      await setReturned(mug.id, 1);

      await expect(
         run((tx) => markTrackingNumbers(tx, { ids: numberIds, marked: true })),
      ).rejects.toThrow('returned');
   });
});

describe('shipping before a parcel', () => {
   it('keeps the staff status until the channel changes', async () => {
      const { order } = await savedOrder(false);
      await run((tx) =>
         changeShippingStatus(tx, { orderId: order.id, status: 'SUSPENDED' }),
      );
      await pull(channelOrder());

      expect(await shipping()).toBe('SUSPENDED');
      await expect(record(order.id)).rejects.toThrow('SUSPENDED');
   });

   it('keeps the channel from undoing a change it accepted', async () => {
      const { order } = await savedOrder(false);
      await run((tx) =>
         changeShippingStatus(tx, { orderId: order.id, status: 'READY' }),
      );
      await answered(await toPush(), accepted('READY'));
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));

      expect(await shipping()).toBe('READY');
   });

   it('refuses a shipped order', async () => {
      const { order } = await savedOrder();

      await expect(
         run((tx) =>
            changeShippingStatus(tx, { orderId: order.id, status: 'READY' }),
         ),
      ).rejects.toThrow('SHIPPED');
   });
});

describe('delivered without a shipment', () => {
   it('delivers the order and stops tracking it', async () => {
      const { order } = await savedOrder(false);
      await run((tx) =>
         setDelivered(tx, { orderId: order.id, delivered: true }),
      );

      expect(await shipping()).toBe('DELIVERED');
      expect(await trackedRows()).toEqual([]);

      await run((tx) =>
         setDelivered(tx, { orderId: order.id, delivered: false }),
      );
      expect(await shipping()).toBe('PENDING');
   });

   it('refuses while a shipment is valid', async () => {
      const { order } = await savedOrder();

      await expect(
         run((tx) => setDelivered(tx, { orderId: order.id, delivered: true })),
      ).rejects.toThrow('valid shipment');
   });
});

const setReturned = (positionId: string, quantity: number) =>
   run((tx) =>
      setReturnedItems(tx, { positions: [{ positionId, quantity }] }),
   );

/** Five shipped mugs, recorded. */
const fiveMugs = async () => {
   const [first] = channelOrder().positions;
   await pull(
      channelOrder({
         positions: [{ ...first, quantity: 5 }],
         shipments: [parcel('TRACK-1', ['line-1'])],
      }),
   );
   const { id, positions } = await storedOrder();
   await record(id);

   return {
      giveBack: (quantity: number) =>
         setReturned(positions[0].id, quantity),
      refund: (quantity: number) =>
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: id,
               positionId: positions[0].id,
               amount: quantity * 1800,
               quantity,
            }),
         ),
   };
};

const returnedMugs = async () =>
   (await storedOrder()).positions[0].returnedQuantity;

describe('refunds', () => {
   it('refuses an order that is not recorded', async () => {
      const { order, delivery } = await savedOrder();

      await expect(
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: delivery.id,
               amount: 1,
            }),
         ),
      ).rejects.toThrow("can't be refunded");
   });

   it('records shipped items as returned', async () => {
      const { order, mug } = await recordedOrder();
      await run((tx) =>
         refund(tx, {
            id: newId(),
            orderId: order.id,
            positionId: mug.id,
            amount: 1800,
            quantity: 1,
         }),
      );

      expect(await storedOrder()).toMatchObject({
         status: 'PARTIALLY_REFUNDED',
         fulfillment: { status: 'PARTIALLY_RETURNED' },
         positions: [{ returnedQuantity: 1 }, {}, {}],
      });
   });

   it('removes items that were not handed over', async () => {
      const { order, spoon } = await recordedOrder(false);
      await run((tx) =>
         refund(tx, {
            id: newId(),
            orderId: order.id,
            positionId: spoon.id,
            amount: 500,
            quantity: 1,
         }),
      );

      expect(await storedOrder()).toMatchObject({
         positions: [{}, { removedQuantity: 1, returnedQuantity: 0 }, {}],
      });
   });

   it('refuses to refund items removed before recording', async () => {
      const { order, mug } = await savedOrder(false);
      const [first, ...others] = channelOrder().positions;

      await pull(
         channelOrder({
            sourceUpdatedAt: later(1),
            positions: [{ ...first, quantity: 1 }, ...others],
         }),
      );
      await record(order.id);
      // Repeating it doesn't change what was charged.
      await record(order.id);
      await run((tx) => setDelivered(tx, { orderId: order.id, delivered: true }));

      const refundMug = (amount: number) =>
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: mug.id,
               amount,
               quantity: 1,
            }),
         );

      await refundMug(1800);

      await expect(refundMug(1)).rejects.toThrow('at most 0,00');
      expect((await storedOrder()).positions[0]).toMatchObject({
         quantity: 2,
         chargedQuantity: 1,
         refundedQuantity: 1,
      });
   });

   it('returns nothing twice when staff recorded it before', async () => {
      const { giveBack, refund } = await fiveMugs();
      await giveBack(3);
      await refund(1);
      await refund(2);
      expect(await returnedMugs()).toBe(3);

      // This one hadn't come back yet.
      await refund(1);
      expect(await returnedMugs()).toBe(4);
   });

   it('returns its own items after staff lowered an earlier return', async () => {
      const { giveBack, refund } = await fiveMugs();
      await refund(3);
      await giveBack(2);
      await refund(2);

      expect(await returnedMugs()).toBe(4);
   });

   it('keeps the status for compensation, capped at the paid', async () => {
      const { order } = await recordedOrder();
      const compensate = (amount: number) =>
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: null,
               amount,
            }),
         );

      await compensate(5000);
      expect((await storedOrder()).status).toBe('RECORDED');
      await expect(compensate(100)).rejects.toThrow('at most 0,99 zł');
   });

   it('refunds the whole order: final, and no longer tracked', async () => {
      const { order, mug, spoon, delivery } = await recordedOrder();

      for (const [position, amount, quantity] of [
         [mug, 3600, 2],
         [spoon, 500, 1],
         [delivery, 999, undefined],
      ] as const) {
         await run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: position.id,
               amount,
               quantity,
            }),
         );
      }

      expect(await storedOrder()).toMatchObject({
         status: 'REFUNDED',
         fulfillment: { status: 'RETURNED' },
      });
      expect(await trackedRows()).toEqual([]);
   });
});

describe('returns', () => {
   it('are a total, so they can be repeated and undone', async () => {
      const { mug } = await savedOrder();
      await setReturned(mug.id, 2);
      await setReturned(mug.id, 2);
      expect(await returnedMugs()).toBe(2);

      await setReturned(mug.id, 1);
      expect(await returnedMugs()).toBe(1);
      expect(await shipping()).toBe('PARTIALLY_RETURNED');

      await setReturned(mug.id, 0);
      expect(await shipping()).toBe('SHIPPED');
   });

   it('refuse more items than can come back', async () => {
      const { mug } = await savedOrder();

      await expect(setReturned(mug.id, 3)).rejects.toThrow('At most 2');
   });

   it('refuse items never handed over, and the delivery', async () => {
      const { mug, delivery } = await savedOrder(false);

      await expect(setReturned(mug.id, 1)).rejects.toThrow('At most 0');
      await expect(setReturned(delivery.id, 1)).rejects.toThrow('Only items');
   });
});

describe('tracked orders and failures', () => {
   it('gives trackOrders its rows, without ended ones', async () => {
      await recordedOrder();
      await pull(channelOrder({ externalId: 'order-2' }));
      await db.insert(trackedOrdersTable).values({
         id: newId(),
         channelId,
         externalId: 'gone',
         sourceUpdatedAt: later(0),
         until: new Date(Date.now() - 1000),
      });

      expect(await toTrack()).toEqual([
         { externalId: 'order-1', sourceUpdatedAt: later(0), recorded: true },
         { externalId: 'order-2', sourceUpdatedAt: later(0), recorded: false },
      ]);
   });

   it('keeps a dismissed order recordable, and follows its shipping', async () => {
      const { order } = await failedUpdate();

      expect(await toTrack()).toMatchObject([{ recorded: false }]);
      await dismissIt();
      // With the date of the version that failed: trackOrders finds it by that.
      expect(await toTrack()).toEqual([
         { externalId: 'order-1', sourceUpdatedAt: later(1), recorded: true },
      ]);

      // Its total is still wrong, but only the parcel is read.
      const light = {
         ...channelOrder({
            sourceUpdatedAt: later(1),
            shipments: [parcel()],
         }),
         total: 1,
      };
      await save(channelId, [light], ['order-1']);

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         total: order.total,
         fulfillment: { status: 'SHIPPED' },
         importFailure: { dismissedAt: expect.any(Date) },
      });
      await expect(record(order.id)).resolves.toHaveLength(1);
      expect(await toTrack()).toMatchObject([{ recorded: true }]);
   });

   it('cancels a dismissed order when the channel does', async () => {
      await failedUpdate();
      await dismissIt();
      await save(
         channelId,
         [{ ...channelOrder({ sourceUpdatedAt: later(2), cancelledAt: later(2) }), total: 1 }],
         ['order-1'],
      );

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
   });

   it('brings the failure back when the order changes again', async () => {
      await failedUpdate();
      await dismissIt();
      const inAnHour = new Date(Date.now() + 60 * 60 * 1000);
      await pull({ ...channelOrder({ sourceUpdatedAt: inAnHour }), total: 1 });

      expect((await storedOrder()).importFailure?.dismissedAt).toBeNull();
      expect(await toTrack()).toEqual([
         { externalId: 'order-1', sourceUpdatedAt: inAnHour, recorded: false },
      ]);
   });

   it("keeps a saved order's warning, however old it is", async () => {
      await failedUpdate();
      await failedLongAgo();

      expect(await toTrack()).toHaveLength(1);
      expect((await storedOrder()).importFailure?.dismissedAt).toBeNull();
   });
});

/** A saved order whose next version has a total that doesn't fit. */
const failedUpdate = async () => {
   const saved = await savedOrder(false);
   await pull({ ...channelOrder({ sourceUpdatedAt: later(1) }), total: 1 });
   return saved;
};

const dismissIt = async () => {
   const [failure] = await failureRows();
   await run((tx) => dismissFailure(tx, { failureId: failure.id }));
};

const failedLongAgo = () =>
   db
      .update(importFailuresTable)
      .set({ createdAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000) });

const toTrack = async () => {
   const { orders } = await run((tx) => ordersToTrack(tx, { channelId }));

   return orders
      .slice()
      .sort((a, b) => a.externalId.localeCompare(b.externalId));
};

const chooseTracking = (orderId: string, window: number | null) =>
   run((tx) => setTrackingWindow(tx, { orderId, window }));

describe('setTrackingWindow()', () => {
   it('stays off through later changes, until staff turn it on', async () => {
      const { order } = await savedOrder(false);
      await chooseTracking(order.id, 0);
      await chooseTracking(order.id, 0);
      expect(await toTrack()).toEqual([]);

      await pull(channelOrder({ sourceUpdatedAt: later(1) }));
      await run((tx) => cancelOrders(tx, [order.id]));
      await run((tx) => restoreOrders(tx, [order.id]));
      expect(await toTrack()).toEqual([]);

      await chooseTracking(order.id, null);
      expect(await toTrack()).toMatchObject([{ sourceUpdatedAt: later(1) }]);
   });

   it('tracks a finished order again, and always', async () => {
      const { order } = await savedOrder(false);
      await run((tx) => cancelOrders(tx, [order.id]));
      expect(await toTrack()).toEqual([]);

      await chooseTracking(order.id, -1);
      expect(await toTrack()).toHaveLength(1);
      expect((await storedOrder()).trackedOrder).toMatchObject({
         until: null,
         window: -1,
      });
   });

   it('keeps the date tracking ended at', async () => {
      const { order } = await savedOrder(false);
      await run((tx) => cancelOrders(tx, [order.id]));
      const ended = (await storedOrder()).trackedOrder;
      await run((tx) => settleOrder(tx, order.id));

      expect(ended?.until).toBeInstanceOf(Date);
      expect((await storedOrder()).trackedOrder?.until).toEqual(ended?.until);
   });
});

const failedImport = async () => {
   await pull({ ...channelOrder(), total: 1 });
   const [failure] = await failureRows();
   return failure;
};

const chooseDismissal = (failureId: string, window: number | null) =>
   run((tx) => setDismissWindow(tx, { failureId, window }));

describe('dismissing orders that never got into WAE', () => {
   it("dismisses them once the channel's window is over", async () => {
      await failedImport();
      expect(await toTrack()).toHaveLength(1);

      await failedLongAgo();
      expect(await toTrack()).toEqual([]);
      expect(await failureRows()).toMatchObject([
         { dismissedAt: expect.any(Date) },
      ]);
   });

   it('leaves alone the ones staff keep, also after later changes', async () => {
      const { id } = await failedImport();
      await chooseDismissal(id, -1);
      await failedLongAgo();
      await pull({ ...channelOrder({ sourceUpdatedAt: later(1) }), total: 1 });

      expect(await toTrack()).toHaveLength(1);
      expect(await failureRows()).toMatchObject([
         { dismissedAt: null, dismissWindow: -1 },
      ]);

      await chooseDismissal(id, null);
      expect(await toTrack()).toEqual([]);
   });

   it('never lists them when the window is 0', async () => {
      await db.update(channelsTable).set({ retryWindow: 0 });
      const failure = await failedImport();

      expect(failure.dismissedAt).toBeInstanceOf(Date);
      expect(await toTrack()).toEqual([]);
   });

   it("refuses a window for a saved order's failure", async () => {
      await failedUpdate();
      const [failure] = await failureRows();

      await expect(chooseDismissal(failure.id, 0)).rejects.toThrow('only staff');
   });
});

describe('restoring an order', () => {
   it('forgets the channel status when restoring an order', async () => {
      const { order } = await savedOrder(false);
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      await run((tx) => cancelOrders(tx, [order.id]));
      await run((tx) => restoreOrders(tx, [order.id]));

      expect((await storedOrder()).fulfillment).toMatchObject({
         status: 'PENDING',
         channelStatus: null,
      });

      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      expect(await shipping()).toBe('READY');
   });
});

const setStatus = (orderId: string, status: 'SUSPENDED' | 'READY') =>
   run((tx) => changeShippingStatus(tx, { orderId, status }));

const failed = (retryable: boolean) => ({
   failures: [{ externalId: 'order-1', reason: 'No.', retryable }],
});

describe('telling the channel', () => {
   it('is needed after every change of shipping by staff', async () => {
      const { order, numberIds } = await savedOrder();
      const change = async (
         service: (tx: Tx) => Promise<Array<string>>,
      ): Promise<number> => {
         await run(service);

         const sent = await toPush();

         await answered(sent, accepted(null));

         return sent.length;
      };

      expect(await toPush()).toEqual([]);
      expect([
         await change((tx) =>
            markTrackingNumbers(tx, { ids: numberIds, marked: true }),
         ),
         await change((tx) =>
            changeShippingStatus(tx, { orderId: order.id, status: 'READY' }),
         ),
         await change((tx) =>
            setDelivered(tx, { orderId: order.id, delivered: true }),
         ),
         await change((tx) =>
            setDelivered(tx, { orderId: order.id, delivered: false }),
         ),
         await change((tx) => cancelOrders(tx, [order.id])),
         await change((tx) => restoreOrders(tx, [order.id])),
      ]).toEqual([1, 1, 1, 1, 1, 1]);
   });

   it("isn't needed when a call is repeated, or the channel cancels", async () => {
      const { order } = await savedOrder(false);

      await setStatus(order.id, 'READY');
      await run((tx) => cancelOrders(tx, [order.id]));
      await answered(await toPush(), accepted('CANCELLED'));
      await run((tx) => cancelOrders(tx, [order.id]));
      expect(await toPush()).toEqual([]);

      await run((tx) => restoreOrders(tx, [order.id]));
      await answered(await toPush(), accepted('PENDING'));
      await run((tx) => restoreOrders(tx, [order.id]));
      expect(await toPush()).toEqual([]);

      await pull(channelOrder());
      await pull(channelOrder({ cancelledAt: later(1) }));
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
      expect(await toPush()).toEqual([]);
   });

   it('is still needed after a failure, but not after a refusal', async () => {
      const { order } = await savedOrder(false);

      await setStatus(order.id, 'SUSPENDED');
      await answered(await toPush(), failed(true));
      expect(await toPush()).toHaveLength(1);

      // Not mentioned = not sent.
      await answered(await toPush(), {});
      expect(await toPush()).toHaveLength(1);

      await answered(await toPush(), failed(false));
      expect(await toPush()).toEqual([]);
      expect(await shipping()).toBe('SUSPENDED');
   });

   it('is needed again when staff change the order meanwhile', async () => {
      const { order } = await savedOrder(false);

      vi.useFakeTimers({ toFake: ['Date'] });

      try {
         await setStatus(order.id, 'SUSPENDED');

         const sent = await toPush();

         vi.advanceTimersByTime(1);
         await setStatus(order.id, 'READY');
         await answered(sent, accepted('SUSPENDED'));
      } finally {
         vi.useRealTimers();
      }

      expect(await toPush()).toMatchObject([{ push: { status: 'READY' } }]);
      await pull(channelOrder({ fulfillmentStatus: 'SUSPENDED' }));
      expect(await shipping()).toBe('READY');
   });

   it("doesn't take our own cancellation for the channel's", async () => {
      const { order } = await savedOrder(false);

      await run((tx) => cancelOrders(tx, [order.id]));
      await answered(await toPush(), accepted('CANCELLED'));
      await run((tx) => restoreOrders(tx, [order.id]));
      // The channel wasn't told about restoring yet.
      await pull(channelOrder({ fulfillmentStatus: 'CANCELLED' }));

      expect((await storedOrder()).status).toBe('PENDING');
   });

   it.each([
      ['the channel was told about restoring', true],
      ['the channel was not told yet', false],
   ])("doesn't hide the buyer's cancellation: %s", async (_, told) => {
      const { order } = await savedOrder(false);

      await run((tx) => cancelOrders(tx, [order.id]));
      await answered(await toPush(), accepted('CANCELLED'));
      await run((tx) => restoreOrders(tx, [order.id]));

      if (told) {
         await answered(await toPush(), accepted('PENDING'));
      }

      const seller = told ? 'PENDING' : 'CANCELLED';

      await pull(
         channelOrder({ cancelledAt: later(1), fulfillmentStatus: seller }),
      );
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });

      // The buyer takes it back.
      await pull(channelOrder());
      expect((await storedOrder()).status).toBe('PENDING');
   });

   it('is about the orders of one channel', async () => {
      const { order } = await savedOrder(false);
      const other = await seedChannel({ externalId: 'other' });

      await setStatus(order.id, 'READY');
      expect(
         await run((tx) => ordersToPush(tx, { channelId: other.id })),
      ).toEqual([]);
   });
});

describe('repeating a call', () => {
   it('gives the saved refund, and refunds once', async () => {
      const { order, mug } = await recordedOrder();
      const input = {
         id: newId(),
         orderId: order.id,
         positionId: mug.id,
         amount: 1800,
         quantity: 1,
      };
      await run((tx) => refund(tx, input));
      const after = withoutUpdatedAt(await storedOrder());

      await run((tx) => refund(tx, input));
      expect(withoutUpdatedAt(await storedOrder())).toBe(after);
      await expect(
         run((tx) => refund(tx, { ...input, amount: 1 })),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
   });

   it('gives the saved refund of a fully refunded position', async () => {
      const { order, mug } = await recordedOrder();
      const input = {
         id: newId(),
         orderId: order.id,
         positionId: mug.id,
         amount: 3600,
         quantity: 2,
      };
      await run((tx) => refund(tx, input));

      await run((tx) => refund(tx, input));

      expect((await storedOrder()).refunds).toMatchObject([{ id: input.id }]);
   });

   it('saves refunds of one call together, with one date', async () => {
      const { order, mug, delivery } = await recordedOrder();
      await run((tx) =>
         refundOrder(tx, {
            orderId: order.id,
            refunds: [
               { id: newId(), positionId: mug.id, amount: 3600, quantity: 2 },
               { id: newId(), positionId: delivery.id, amount: 999 },
            ],
         }),
      );
      const { refunds } = await storedOrder();

      expect(refunds).toHaveLength(2);
      expect(refunds[0].createdAt).toEqual(refunds[1].createdAt);
   });

   it('keeps the first mark, also once the order is cancelled', async () => {
      const { order, numberIds } = await savedOrder();
      const mark = () =>
         run((tx) => markTrackingNumbers(tx, { ids: numberIds, marked: true }));
      await mark();
      await run((tx) => cancelOrders(tx, [order.id]));
      const before = await storedOrder();

      expect(await mark()).toEqual([order.id]);
      expect((await storedOrder()).shipments).toEqual(before.shipments);
   });

   it('keeps the date of a delivery without a shipment', async () => {
      const { order } = await savedOrder(false);
      const deliver = () =>
         run((tx) => setDelivered(tx, { orderId: order.id, delivered: true }));
      await deliver();
      const before = (await storedOrder()).fulfillment;
      await deliver();

      expect((await storedOrder()).fulfillment).toEqual(before);
   });

   it('keeps the document type staff chose, also once recorded', async () => {
      const { order } = await savedOrder();
      const change = (requiredDocumentType: 'RECEIPT' | 'INVOICE') =>
         run((tx) =>
            changeRequiredDocumentType(tx, {
               orderId: order.id,
               requiredDocumentType,
            }),
         );
      await change('INVOICE');
      await record(order.id);

      await expect(change('INVOICE')).resolves.toEqual([order.id]);
      await expect(change('RECEIPT')).rejects.toThrow("Can't change");
   });
});
