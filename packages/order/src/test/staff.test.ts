import { db, importFailuresTable, trackedOrdersTable } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import {
   cancelOrders,
   changeRequiredDocumentType,
   changeShippingStatus,
   dismissFailure,
   fulfillmentPushOf,
   markTrackingNumbers,
   ordersToTrack,
   recordReturn,
   refundOrder,
   restoreOrders,
   savePushedFulfillment,
   setDelivered,
   undoReturn,
} from '../index';
import {
   channelOrder,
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
      const push = await run((tx) =>
         fulfillmentPushOf(tx, { orderId: order.id }),
      );

      expect(push).toEqual({
         externalId: 'order-1',
         status: 'CANCELLED',
         invalidTrackingNumbers: [],
         validTrackingNumbers: [],
      });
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
      const push = await run((tx) =>
         fulfillmentPushOf(tx, { orderId: order.id }),
      );

      expect(push).toMatchObject({
         status: 'PENDING',
         invalidTrackingNumbers: ['TRACK-1'],
      });

      await run((tx) =>
         markTrackingNumbers(tx, { ids: numberIds, marked: false }),
      );
      expect(await shipping()).toBe('SHIPPED');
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
      await run((tx) =>
         recordReturn(tx, { id: newId(), positionId: mug.id, quantity: 1 }),
      );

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
      await run((tx) =>
         savePushedFulfillment(tx, { orderId: order.id, status: 'READY' }),
      );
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
         run((tx) =>
            recordReturn(tx, {
               id: newId(),
               positionId: positions[0].id,
               quantity,
            }),
         ),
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

const mugReturns = async () => (await storedOrder()).positions[0].returns;
const returnedMugs = async () =>
   (await mugReturns()).reduce((sum, r) => sum + r.quantity, 0);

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
         positions: [
            { returns: [{ quantity: 1, refundId: expect.any(String) }] },
            {},
            {},
         ],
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
         positions: [{}, { removedQuantity: 1, returns: [] }, {}],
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
      const [{ id }] = await mugReturns();
      // What the dialog sends for "2 instead of 3".
      await run((tx) => undoReturn(tx, { returnId: id }));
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
   it('can be undone', async () => {
      const { mug } = await savedOrder();
      const saved = await run((tx) =>
         recordReturn(tx, { id: newId(), positionId: mug.id, quantity: 2 }),
      );
      await run((tx) => undoReturn(tx, { returnId: saved.id }));

      expect(await shipping()).toBe('SHIPPED');
   });

   it('refuses more items than can come back', async () => {
      const { mug } = await savedOrder();

      await expect(
         run((tx) =>
            recordReturn(tx, { id: newId(), positionId: mug.id, quantity: 3 }),
         ),
      ).rejects.toThrow('At most 2');
   });
});

describe('tracked orders and failures', () => {
   it('gives trackOrders its rows, without expired ones', async () => {
      const { order } = await recordedOrder();
      await pull(channelOrder({ externalId: 'order-2' }));
      await db.insert(trackedOrdersTable).values({
         id: newId(),
         channelId,
         externalId: 'gone',
         sourceUpdatedAt: later(0),
         until: new Date(Date.now() - 1000),
      });

      const input = await run((tx) => ordersToTrack(tx, { channelId }));

      const byId = input.orders
         .slice()
         .sort((a, b) => a.externalId.localeCompare(b.externalId));

      expect(byId).toEqual([
         { externalId: 'order-1', sourceUpdatedAt: later(0), recorded: true },
         { externalId: 'order-2', sourceUpdatedAt: later(0), recorded: false },
      ]);
      expect(order.id).toBeDefined();
   });

   it('records a dismissed failure, and stops tracking it', async () => {
      const { order } = await savedOrder(false);
      await pull({ ...channelOrder({ sourceUpdatedAt: later(1) }), total: 1 });
      const [failure] = await db.select().from(importFailuresTable);

      await run((tx) => dismissFailure(tx, { failureId: failure.id }));

      expect(await trackedRows()).toEqual([]);
      await expect(record(order.id)).resolves.toHaveLength(1);
   });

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

   it('gives the saved return, and refuses other data', async () => {
      const { mug } = await savedOrder();
      const input = { id: newId(), positionId: mug.id, quantity: 1 };
      const first = await run((tx) => recordReturn(tx, input));

      expect(await run((tx) => recordReturn(tx, input))).toEqual(first);
      expect((await storedOrder()).positions[0].returns).toHaveLength(1);
      await expect(
         run((tx) => recordReturn(tx, { ...input, quantity: 2 })),
      ).rejects.toMatchObject({ code: 'CONFLICT' });
   });

   it('undoes a return once', async () => {
      const { mug } = await savedOrder();
      const { id } = await run((tx) =>
         recordReturn(tx, { id: newId(), positionId: mug.id, quantity: 1 }),
      );

      await run((tx) => undoReturn(tx, { returnId: id }));
      await run((tx) => undoReturn(tx, { returnId: id }));
      expect(await shipping()).toBe('SHIPPED');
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
