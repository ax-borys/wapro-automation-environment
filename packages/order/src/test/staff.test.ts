import {
   channelsTable,
   db,
   importFailuresTable,
   shipmentPositionsTable,
   shipmentsTable,
   trackedOrdersTable,
   trackingNumbersTable,
} from '@wae/db';
import type { Tx } from '@wae/db';
import { recordingCopyOf } from '@wae/kernel';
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
   recordOrders,
   setReturnedItems,
   setShipmentItems,
   setTrackingWindow,
} from '../index';
import { requestPush } from '../services/request-push';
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
   pushed: [{ externalId: 'order-1', status, addedTrackingNumbers: [] }],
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
               newTrackingNumbers: [],
               invalidTrackingNumbers: [],
               validTrackingNumbers: [],
            },
         },
      ]);
   });
});

describe('tracking numbers', () => {
   it('falls back to the status before when staff mark every number', async () => {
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

   it('goes back to the last status before the parcel', async () => {
      const { order } = await savedOrder(false);
      await run((tx) =>
         changeShippingStatus(tx, { orderId: order.id, status: 'READY' }),
      );
      await answered(await toPush(), accepted('READY'));
      // Allegro's own SENT is no status WAE follows.
      await pull(
         channelOrder({ shipments: [parcel()], fulfillmentStatus: null }),
      );
      expect(await shipping()).toBe('SHIPPED');

      const { shipments } = await storedOrder();
      const ids = shipments.flatMap((s) => s.trackingNumbers.map((n) => n.id));
      await run((tx) => markTrackingNumbers(tx, { ids, marked: true }));

      expect(await shipping()).toBe('READY');
      expect(await toPush()).toMatchObject([{ push: { status: 'READY' } }]);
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

   it('is not cleared while items came back', async () => {
      const { order, mug } = await savedOrder(false);
      const deliver = (delivered: boolean) =>
         run((tx) => setDelivered(tx, { orderId: order.id, delivered }));

      await deliver(true);
      await setReturned(mug.id, 1);
      await expect(deliver(false)).rejects.toThrow('Undo their return');

      await setReturned(mug.id, 0);
      await deliver(false);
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

/** What the order's parcels hold, by title. */
const held = async () => (await storedOrder()).shipments.map((s) => s.held);

const setItems = (shipmentId: string, items: Record<string, number>) =>
   run((tx) =>
      setShipmentItems(tx, {
         shipmentId,
         items: Object.entries(items).map(([positionId, quantity]) => ({
            positionId,
            quantity,
         })),
      }),
   );

const shipped = (lines?: Array<string>) =>
   channelOrder({ shipments: [parcel('A', lines)] });

/** A parcel whose channel counts its mugs. */
const withMugs = (quantity: number) =>
   channelOrder({
      shipments: [
         {
            ...parcel('A'),
            positions: [{ externalId: 'line-1', quantity }],
         },
      ],
   });

describe('the items of a parcel', () => {
   it('makes the order partly shipped while an item has no parcel', async () => {
      await pull(channelOrder({ shipments: [parcel('A', ['line-1'])] }));
      const { positions, shipments } = await storedOrder();
      const [mug, spoon] = positions;

      expect(await shipping()).toBe('PARTIALLY_SHIPPED');
      expect((await trackedRows())[0].until).toBeNull();

      // Not picked up yet, so the spoon goes into the same parcel.
      await setItems(shipments[0].id, { [spoon.id]: 1 });
      expect(await shipping()).toBe('SHIPPED');
      expect(await held()).toEqual([
         [
            { title: 'Mug', quantity: 2 },
            { title: 'Spoon', quantity: 1 },
         ],
      ]);

      await setItems(shipments[0].id, { [mug.id]: 1 });
      expect(await shipping()).toBe('PARTIALLY_SHIPPED');
   });

   it('tells the channel once nothing is sent anymore', async () => {
      const { mug, spoon } = await savedOrder();
      const [{ id }] = (await storedOrder()).shipments;
      expect(await shipping()).toBe('SHIPPED');
      expect(await toPush()).toEqual([]);

      await setItems(id, { [mug.id]: 0, [spoon.id]: 0 });
      const status = await shipping();
      expect(status).not.toBe('SHIPPED');
      expect(await toPush()).toMatchObject([{ push: { status } }]);
   });

   it('tells the channel nothing while the status stays', async () => {
      await pull(shipped(['line-1']));
      const { positions, shipments } = await storedOrder();
      await setItems(shipments[0].id, { [positions[0].id]: 1 });

      expect(await shipping()).toBe('PARTIALLY_SHIPPED');
      expect(await toPush()).toEqual([]);
   });

   it('is never overwritten by the channel once staff changed it', async () => {
      await pull(shipped());
      const { positions, shipments } = await storedOrder();
      await setItems(shipments[0].id, { [positions[0].id]: 1 });

      await pull(shipped());
      await pull(shipped(['line-2']));
      await pull(shipped());
      expect((await held())[0]).toContainEqual({ title: 'Mug', quantity: 1 });
   });

   it('follows the channel again once staff set what it says', async () => {
      await pull(withMugs(2));
      const { positions, shipments } = await storedOrder();
      await setItems(shipments[0].id, { [positions[0].id]: 1 });
      await setItems(shipments[0].id, { [positions[0].id]: 2 });
      await pull(withMugs(1));

      expect(await held()).toEqual([[{ title: 'Mug', quantity: 1 }]]);
   });

   it('can be in two parcels, e.g. after a wrong address', async () => {
      await pull(channelOrder({ shipments: [parcel('A'), parcel('B')] }));
      const { positions, shipments } = await storedOrder();

      for (const { id } of shipments) {
         await setItems(id, { [positions[0].id]: 2 });
      }

      expect((await held()).map(([mugs]) => mugs.quantity)).toEqual([2, 2]);
      expect(await shipping()).toBe('SHIPPED');
   });

   it('changes nothing when repeated', async () => {
      await savedOrder();
      const { positions, shipments } = await storedOrder();
      await setItems(shipments[0].id, { [positions[0].id]: 1 });
      const before = withoutUpdatedAt(await storedOrder());
      await setItems(shipments[0].id, { [positions[0].id]: 1 });

      expect(withoutUpdatedAt(await storedOrder())).toBe(before);
   });

   it('refuses what cannot be in it', async () => {
      const { mug, spoon, delivery } = await savedOrder();
      const [{ id }] = (await storedOrder()).shipments;

      await expect(setItems(id, { [mug.id]: 3 })).rejects.toThrow('only 2');
      await expect(setItems(id, { [delivery.id]: 0 })).resolves.toBeDefined();
      await expect(setItems(id, { [delivery.id]: 1 })).rejects.toThrow(
         'only items',
      );
      await expect(setItems(newId(), { [mug.id]: 1 })).rejects.toThrow(
         'no shipment',
      );

      await setReturned(mug.id, 1);
      await expect(setItems(id, { [mug.id]: 1 })).rejects.toThrow('Undo');
      await setItems(id, { [spoon.id]: 0 });

      await setReturned(mug.id, 0);
      await setItems(id, { [spoon.id]: 1 });
      await setReturned(mug.id, 2);
      await setReturned(spoon.id, 1);
      await expect(setItems(id, { [spoon.id]: 0 })).rejects.toThrow(
         'RETURNED',
      );
   });
});

/** What the future "add a tracking number" will save. */
const addNumber = async () => {
   const { order, mug } = await savedOrder(false);
   const shipmentId = newId();

   await db.insert(shipmentsTable).values({
      id: shipmentId,
      orderId: order.id,
   });
   await db.insert(shipmentPositionsTable).values({
      id: newId(),
      shipmentId,
      positionId: mug.id,
      channelQuantity: 0,
      staffQuantity: 2,
   });
   await db.insert(trackingNumbersTable).values({
      id: newId(),
      shipmentId,
      number: 'OWN-1',
      carrier: 'DPD',
      source: 'STAFF',
      onChannel: false,
   });
   await run((tx) => settleOrder(tx, order.id));
   await run((tx) => requestPush(tx, [order.id]));

   return shipmentId;
};

describe('tracking numbers staff add', () => {
   it('are sent until the channel has them', async () => {
      await addNumber();
      const first = await toPush();

      expect(first).toMatchObject([
         {
            push: {
               status: 'SHIPPED',
               newTrackingNumbers: [
                  {
                     number: 'OWN-1',
                     carrier: 'DPD',
                     positions: [{ externalId: 'line-1', quantity: 2 }],
                  },
               ],
               validTrackingNumbers: [],
            },
         },
      ]);

      await answered(first, accepted('SHIPPED'));
      const second = await toPush();
      expect(second).toHaveLength(1);

      await answered(second, {
         pushed: [
            {
               externalId: 'order-1',
               status: 'SHIPPED',
               addedTrackingNumbers: ['OWN-1'],
            },
         ],
      });
      expect(await toPush()).toEqual([]);
      expect((await storedOrder()).shipments[0].trackingNumbers).toMatchObject([
         { onChannel: true, markedAt: null },
      ]);
   });

   it('come back from the channel as the same parcel', async () => {
      const shipmentId = await addNumber();
      await pull(channelOrder({ shipments: [parcel('OWN-1')] }));

      expect((await storedOrder()).shipments).toMatchObject([
         {
            id: shipmentId,
            externalId: 'OWN-1',
            trackingNumbers: [{ number: 'OWN-1', source: 'STAFF' }],
         },
      ]);
   });
});

describe('recording what staff saw', () => {
   it('refuses an order that changed meanwhile, and says what', async () => {
      const { order } = await savedOrder(false);
      const seen = recordingCopyOf(order);
      const recordSeen = () => run((tx) => recordOrders(tx, [seen]));

      const [mug, spoon] = channelOrder().positions;
      await pull(
         channelOrder({
            sourceUpdatedAt: later(1),
            positions: [{ ...mug, quantity: 1 }, spoon],
         }),
      );

      await expect(recordSeen()).rejects.toThrow(
         'order-1 (Mug: 1 item, not 2; the total is 32,99 zł, not 50,99 zł)',
      );
      expect((await storedOrder()).status).toBe('PENDING');

      await record(order.id);
      // Recorded already: a repeated request isn't compared again.
      await expect(recordSeen()).resolves.toEqual([order.id]);
   });
});

describe('refunds', () => {
   it('name what differs when an id is used again', async () => {
      const { order, mug, spoon } = await recordedOrder();
      const id = newId();
      const again = (change: Partial<Parameters<typeof refund>[1]> = {}) =>
         run((tx) =>
            refund(tx, {
               id,
               orderId: order.id,
               positionId: mug.id,
               amount: 1000,
               quantity: 1,
               ...change,
            }),
         );

      await again();
      await again();
      expect((await storedOrder()).refunds).toMatchObject([
         { positionId: mug.id, quantity: 1, amount: 1000 },
      ]);

      await expect(again({ quantity: 2 })).rejects.toThrow('1, not 2');
      await expect(again({ amount: 900 })).rejects.toThrow(
         'with 10,00 zł, not 9,00 zł',
      );
      await expect(again({ positionId: spoon.id })).rejects.toThrow(
         'another position',
      );
   });

   it('take items that were not sent before the sent ones', async () => {
      const { order, mug } = await recordedOrder(false);
      await pull(channelOrder({ shipments: [parcel()] }));
      const [{ id }] = (await storedOrder()).shipments;
      await setItems(id, { [mug.id]: 1 });

      const refundOne = () =>
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: mug.id,
               amount: 1800,
               quantity: 1,
            }),
         );

      await refundOne();
      expect((await storedOrder()).positions[0]).toMatchObject({
         removedQuantity: 1,
         returnedQuantity: 0,
      });
      await refundOne();
      expect((await storedOrder()).positions[0]).toMatchObject({
         removedQuantity: 1,
         returnedQuantity: 1,
      });
   });

   it('give one item back in parts', async () => {
      const { order, mug } = await recordedOrder(false);
      const part = (quantity: number, amount: number) =>
         run((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: mug.id,
               amount,
               quantity,
            }),
         );

      await expect(part(0, 100)).rejects.toThrow('higher than the price');
      await part(1, 1000);
      await expect(part(0, 801)).rejects.toThrow('higher than the price');
      await part(0, 800);

      expect((await storedOrder()).positions[0]).toMatchObject({
         quantity: 2,
         removedQuantity: 1,
      });
   });

   it('of everything that was not sent end the order, and tell the channel', async () => {
      const { order, mug, spoon } = await recordedOrder(false);
      await run((tx) =>
         refundOrder(tx, {
            orderId: order.id,
            refunds: [
               { id: newId(), positionId: mug.id, amount: 3600, quantity: 2 },
               { id: newId(), positionId: spoon.id, amount: 500, quantity: 1 },
            ],
         }),
      );

      expect((await storedOrder()).status).toBe('PARTIALLY_REFUNDED');
      expect(await trackedRows()).toEqual([]);
      expect(
         (await run((tx) => ordersToPush(tx, { channelId }))).map(
            ({ push }) => push.status,
         ),
      ).toEqual(['CANCELLED']);
      await expect(
         run((tx) =>
            changeShippingStatus(tx, { orderId: order.id, status: 'READY' }),
         ),
      ).rejects.toThrow('CANCELLED');
      await expect(
         run((tx) => setDelivered(tx, { orderId: order.id, delivered: true })),
      ).rejects.toThrow('no items left');
   });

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
   it('goes back to the last status the channel had', async () => {
      const { order } = await savedOrder(false);
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      await run((tx) => cancelOrders(tx, [order.id]));
      await run((tx) => restoreOrders(tx, [order.id]));

      expect(await shipping()).toBe('READY');
   });

   it('starts at PENDING once the channel had our cancellation', async () => {
      const { order } = await savedOrder(false);
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      await run((tx) => cancelOrders(tx, [order.id]));
      await answered(await toPush(), accepted('CANCELLED'));
      await run((tx) => restoreOrders(tx, [order.id]));

      expect(await shipping()).toBe('PENDING');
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
