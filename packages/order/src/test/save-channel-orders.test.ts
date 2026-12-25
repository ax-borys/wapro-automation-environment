import {
   contactsTable,
   db,
   fulfillmentsTable,
   ordersTable,
   trackingNumbersTable,
} from '@wae/db';
import { isCancelledAfterShipping, isRefundNeeded } from '@wae/kernel';
import type { ChannelOrder } from '@wae/contract';
import type { Tx } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import * as v from 'valibot';
import {
   cancelOrders,
   markTrackingNumbers,
   changeRequiredDocumentType,
   dismissFailure,
   restoreOrders,
   saveChannelOrders,
   saveChannelOrdersInputSchema,
   setDelivered,
   setReturnedItems,
} from '../index';
import {
   T0,
   address,
   channelOrder,
   failureRows,
   later,
   mug,
   numbersOf,
   parcel,
   record,
   refund,
   save,
   spoon,
   storedOrder,
   trackedRows,
   withoutUpdatedAt,
} from './fixtures';

const DAY = 24 * 60 * 60 * 1000;

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const pull = (...orders: Array<unknown>) => save(channelId, orders);

const quantities = async () =>
   Object.fromEntries(
      (await storedOrder()).positions.map((p) => [
         p.title,
         [p.quantity, p.removedQuantity],
      ]),
   );

/** The channel's next version, with every item removed: that's cancelled. */
const nothingLeft = (minutes: number, shipments: ChannelOrder['shipments'] = []) =>
   channelOrder({
      sourceUpdatedAt: later(minutes),
      cancelledAt: later(minutes),
      positions: [],
      shipments,
   });

const staff = <T>(service: (tx: Tx) => Promise<T>) =>
   db.transaction((tx) => service(tx));

/** What parseChannelOrders returns for one good order. */
const valid = {
   channelId: '0193f0c4-8b2a-7c3d-9e4f-a1b2c3d4e5f6',
   orders: [channelOrder()],
   recordedOrders: [],
   failures: [],
};

const passes = (input: unknown) =>
   v.safeParse(saveChannelOrdersInputSchema, input).success;

describe('saveChannelOrdersInputSchema', () => {
   it('accepts what parseChannelOrders returns', () => {
      expect(passes(valid)).toBe(true);
   });

   it.each<[string, unknown]>([
      [
         'an order that breaks the rules',
         { ...valid, orders: [{ ...channelOrder(), total: 1 }] },
      ],
      ['a channel id that is not an id', { ...valid, channelId: 'allegro' }],
      [
         'a failure without a date',
         { ...valid, failures: [{ externalId: 'x', reason: 'y' }] },
      ],
      ['a missing list', { ...valid, recordedOrders: undefined }],
   ])('rejects %s', (_, input) => {
      expect(passes(input)).toBe(false);
   });
});

describe('saveChannelOrders(), a new order', () => {
   it('saves it with everything that belongs to it', async () => {
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         channel: { id: channelId },
         buyerExternalId: null,
         buyer: { firstName: 'Anna', address },
         total: 5099,
         positions: [
            {
               kind: 'PRODUCT',
               title: 'Mug',
               quantity: 2,
               offer: { title: 'Mug' },
            },
            { kind: 'PRODUCT', title: 'Spoon', quantity: 1 },
            {
               kind: 'DELIVERY',
               title: 'Courier',
               quantity: 1,
               unitPrice: 999,
               deliveryMethod: { name: 'Courier', productId: null },
            },
         ],
         payments: [{ status: 'PAID', amount: 5099 }],
         fulfillment: { status: 'READY', channelStatus: 'READY' },
         shipments: [],
         trackedOrder: { until: null, sourceUpdatedAt: T0 },
         importFailure: null,
      });
   });

   it('changes nothing when it is saved again', async () => {
      await pull(channelOrder());
      const first = await storedOrder();
      await pull(channelOrder());

      expect(withoutUpdatedAt(await storedOrder())).toEqual(
         withoutUpdatedAt(first),
      );
      expect(await db.select().from(contactsTable)).toHaveLength(2);
   });

   it('keeps orders with the same id from two channels apart', async () => {
      const other = await seedChannel({ externalId: 'account-2' });

      await pull(channelOrder());
      await save(other.id, [channelOrder()]);

      expect(await db.select().from(ordersTable)).toHaveLength(2);
   });

   it('leaves out items removed before it was saved', async () => {
      await pull(channelOrder({ positions: [mug, { ...spoon, quantity: 0 }] }));

      expect(await quantities()).toEqual({ Mug: [2, 0], Courier: [1, 0] });
   });
});

describe('saveChannelOrders(), before recording', () => {
   it('copies changes: positions, buyer, delivery and notes', async () => {
      await pull(channelOrder());
      await pull(
         channelOrder({
            sourceUpdatedAt: later(1),
            positions: [{ ...mug, unitPrice: 1700 }, spoon],
            buyer: { ...channelOrder().buyer, lastName: 'Kowalska' },
            delivery: { ...channelOrder().delivery, cost: 0 },
            buyerNote: 'Please hurry',
         }),
      );

      expect(await storedOrder()).toMatchObject({
         total: 3900,
         buyerNote: 'Please hurry',
         buyer: { lastName: 'Kowalska' },
         positions: [
            { title: 'Mug', unitPrice: 1700 },
            { title: 'Spoon' },
            { kind: 'DELIVERY', unitPrice: 0 },
         ],
      });
   });

   it('keeps what the channel removes, and gives it back', async () => {
      await pull(channelOrder());
      await pull(channelOrder({ positions: [{ ...mug, quantity: 1 }] }));

      expect(await quantities()).toEqual({
         Mug: [2, 1],
         Spoon: [1, 1],
         Courier: [1, 0],
      });

      await pull(channelOrder());

      expect(await quantities()).toEqual({
         Mug: [2, 0],
         Spoon: [1, 0],
         Courier: [1, 0],
      });
   });

   it('cancels the order when every item is removed, until they are back', async () => {
      await pull(channelOrder());
      await pull(nothingLeft(0));

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         fulfillment: { status: 'CANCELLED', cancelledAt: expect.any(Date) },
      });

      await pull(channelOrder());

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         total: 5099,
      });
   });

   it('does not import an order that never had items here', async () => {
      await pull(broken());
      await pull(nothingLeft(1));

      expect(await db.select().from(ordersTable)).toEqual([]);
      expect(await failureRows()).toEqual([]);
      expect(await trackedRows()).toEqual([]);
   });

   it('ignores data older than what is stored', async () => {
      await pull(channelOrder({ sourceUpdatedAt: later(5) }));
      await pull(channelOrder({ buyerNote: 'old' }));

      expect((await storedOrder()).buyerNote).toBeNull();
   });

   it("leaves the staff's document type alone", async () => {
      await pull(channelOrder());
      const { id } = await storedOrder();
      await db.transaction((tx) =>
         changeRequiredDocumentType(tx, {
            orderId: id,
            requiredDocumentType: 'INVOICE',
         }),
      );
      await pull(channelOrder({ requiredDocumentType: 'RECEIPT' }));

      expect((await storedOrder()).requiredDocumentType).toBe('INVOICE');
   });
});

describe('saveChannelOrders(), last seen', () => {
   it("takes the channel's status only when it changed there", async () => {
      await pull(channelOrder({ fulfillmentStatus: 'PREPARING' }));
      // As if staff set it.
      await db.update(fulfillmentsTable).set({ status: 'SUSPENDED' });

      await pull(channelOrder({ fulfillmentStatus: 'PREPARING' }));
      expect((await storedOrder()).fulfillment?.status).toBe('SUSPENDED');

      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      expect((await storedOrder()).fulfillment).toMatchObject({
         status: 'READY',
         channelStatus: 'READY',
      });
   });

   it('ignores statuses WAE does not follow', async () => {
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      await pull(channelOrder({ fulfillmentStatus: null }));

      expect((await storedOrder()).fulfillment).toMatchObject({
         status: 'READY',
         channelStatus: 'READY',
      });
   });
});

/** The titles of what the first parcel holds. */
const held = async () =>
   (await storedOrder()).shipments[0].held.map(({ title }) => title);

describe('saveChannelOrders(), shipments', () => {
   it('ships the order once a parcel has a tracking number', async () => {
      await pull(channelOrder());
      await pull(channelOrder({ shipments: [parcel()] }));

      const order = await storedOrder();
      const shippedAt = order.fulfillment?.shippedAt;

      expect(order).toMatchObject({
         fulfillment: { status: 'SHIPPED', shippedAt: expect.any(Date) },
         shipments: [
            {
               externalId: 'TRACK-1',
               held: [
                  { title: 'Mug', quantity: 2 },
                  { title: 'Spoon', quantity: 1 },
               ],
               trackingNumbers: [
                  { number: 'TRACK-1', source: 'CHANNEL', markedAt: null },
               ],
            },
         ],
      });
      expect(order.trackedOrder?.until).toEqual(
         new Date((shippedAt?.getTime() ?? 0) + 3 * DAY),
      );
   });

   it('follows items the channel adds to a parcel or removes', async () => {
      await pull(channelOrder({ shipments: [parcel('A', ['line-1'])] }));
      await pull(channelOrder({ shipments: [parcel('A')] }));
      expect(await held()).toEqual(['Mug', 'Spoon']);

      await pull(channelOrder({ shipments: [parcel('A', ['line-2'])] }));
      expect(await held()).toEqual(['Spoon']);
      expect((await storedOrder()).fulfillment?.status).toBe(
         'PARTIALLY_SHIPPED',
      );
   });

   it('gives all items to the new parcel once the old is invalid', async () => {
      const first = parcel('A');
      await pull(channelOrder({ shipments: [first, parcel('B')] }));
      // The channel removed the parcel with the wrong address.
      await pull(channelOrder({ shipments: [parcel('B')] }));

      const { shipments, fulfillment } = await storedOrder();

      expect(shipments.find((s) => s.externalId === 'B')?.held).toEqual([
         { title: 'Mug', quantity: 2 },
         { title: 'Spoon', quantity: 1 },
      ]);
      expect(fulfillment?.status).toBe('SHIPPED');
   });

   it('stops copying who gets the items once they are shipped', async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      await pull(
         channelOrder({
            shipments: [parcel()],
            recipient: { ...channelOrder().recipient, lastName: 'Kowalska' },
            sellerNote: 'checked',
         }),
      );

      expect(await storedOrder()).toMatchObject({
         sellerNote: 'checked',
         fulfillment: { recipient: { lastName: 'Nowak' } },
      });
   });

   it('marks a number that disappears, unmarks it when back', async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      await pull(channelOrder());

      expect((await numbersOf()).get('TRACK-1')).toMatchObject({
         onChannel: false,
         markedBy: 'CHANNEL',
      });
      expect((await storedOrder()).fulfillment).toMatchObject({
         status: 'PENDING',
         shippedAt: null,
      });

      await pull(channelOrder({ shipments: [parcel()] }));

      expect((await numbersOf()).get('TRACK-1')).toMatchObject({
         onChannel: true,
         markedAt: null,
      });
      expect((await storedOrder()).fulfillment?.status).toBe('SHIPPED');
   });

   it('keeps a number that disappears once its items came back', async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      const [{ id: positionId }] = (await storedOrder()).positions;
      const setReturned = (quantity: number) =>
         db.transaction((tx) =>
            setReturnedItems(tx, { positions: [{ positionId, quantity }] }),
         );
      await setReturned(1);
      const gone = channelOrder({ sourceUpdatedAt: later(1), shipments: [] });
      await pull(gone);

      expect(await storedOrder()).toMatchObject({
         fulfillment: { status: 'PARTIALLY_RETURNED' },
         shipments: [{ trackingNumbers: [{ markedAt: null }] }],
      });

      // The return was a mistake, so the number's disappearing counts.
      await setReturned(0);
      await pull(gone);

      expect(await storedOrder()).toMatchObject({
         fulfillment: { status: 'PENDING' },
         shipments: [{ trackingNumbers: [{ markedBy: 'CHANNEL' }] }],
      });
   });

   it("keeps a staff mark while the channel still has the number", async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      await db
         .update(trackingNumbersTable)
         .set({ markedAt: new Date(), markedBy: 'STAFF' });
      await pull(channelOrder({ shipments: [parcel()] }));

      expect((await numbersOf()).get('TRACK-1')?.markedBy).toBe('STAFF');
      expect((await storedOrder()).fulfillment?.status).toBe('PENDING');
   });

   it('saves a new number of a cancelled order already marked', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));
      await pull(channelOrder({ cancelledAt: T0, shipments: [parcel()] }));

      expect((await numbersOf()).get('TRACK-1')?.markedBy).toBe('CHANNEL');
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         fulfillment: { status: 'CANCELLED' },
      });
   });
});

describe('saveChannelOrders(), cancelled on the channel', () => {
   it('saves a new order as cancelled, tracked for the window', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));

      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         sourceCancelledAt: T0,
         fulfillment: { status: 'CANCELLED' },
      });
      expect(order.trackedOrder?.until).toEqual(
         new Date((order.cancelledAt?.getTime() ?? 0) + DAY),
      );
   });

   it('counts once: an order staff restored stays restored', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));
      const { id } = await storedOrder();
      await db.transaction((tx) => restoreOrders(tx, [id]));
      await pull(channelOrder({ cancelledAt: T0 }));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         fulfillment: { status: 'PENDING' },
      });
   });

   it('restores the order when the channel takes it back', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));
      await pull(channelOrder({ fulfillmentStatus: 'READY' }));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         cancelledBy: null,
         sourceCancelledAt: null,
         fulfillment: { status: 'READY' },
         trackedOrder: { until: null },
      });
   });

   it('does not reopen an order that staff cancelled', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));
      await pull(channelOrder());
      const { id } = await storedOrder();
      await db.transaction((tx) => cancelOrders(tx, [id]));
      await pull(channelOrder());

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'STAFF',
      });
      expect(await trackedRows()).toEqual([]);
   });

   it('waits while something is handed over, then cancels', async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      await pull(channelOrder({ cancelledAt: T0, shipments: [parcel()] }));

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         buyerCancellation: 'OPEN',
         sourceCancelledAt: T0,
         fulfillment: { status: 'SHIPPED' },
      });

      // The parcel is gone from the channel too.
      await pull(channelOrder({ cancelledAt: T0 }));

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
      });
   });

   it('says so while it is shipped, and cancels once the parcel is marked', async () => {
      const cancelled = channelOrder({
         cancelledAt: T0,
         shipments: [parcel()],
      });

      await pull(channelOrder({ shipments: [parcel()] }));
      expect(isCancelledAfterShipping(await storedOrder())).toBe(false);
      await pull(cancelled);
      expect(isCancelledAfterShipping(await storedOrder())).toBe(true);

      const number = (await numbersOf()).get('TRACK-1');
      await staff((tx) =>
         markTrackingNumbers(tx, { ids: [number?.id ?? ''], marked: true }),
      );
      await pull(cancelled);

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         positions: [{ quantity: 2, removedQuantity: 0 }, {}, {}],
      });
   });

   it('needs a refund at once when a cancelled, shipped order is recorded', async () => {
      await pull(channelOrder({ shipments: [parcel()] }));
      await pull(channelOrder({ cancelledAt: T0, shipments: [parcel()] }));
      await record((await storedOrder()).id);

      expect(isRefundNeeded(await storedOrder())).toBe(true);
   });

   it("cancels for the seller's cancellation, and restores with it", async () => {
      await pull(channelOrder());
      await pull(channelOrder({ fulfillmentStatus: 'CANCELLED' }));
      // Still cancelled there: nothing was taken back.
      await pull(channelOrder({ fulfillmentStatus: 'CANCELLED' }));
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         sourceCancelledAt: null,
         fulfillment: { channelStatus: 'CANCELLED' },
      });

      await pull(channelOrder({ fulfillmentStatus: 'READY' }));
      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         fulfillment: { status: 'READY', channelStatus: 'READY' },
      });
   });

   it('restores only once neither the buyer nor the seller cancels', async () => {
      await pull(
         channelOrder({ cancelledAt: T0, fulfillmentStatus: 'CANCELLED' }),
      );
      await pull(channelOrder({ cancelledAt: T0 }));
      expect((await storedOrder()).status).toBe('CANCELLED');

      await pull(channelOrder());
      expect((await storedOrder()).status).toBe('PENDING');
   });

   it('keeps staff\'s cancellation when the buyer takes theirs back', async () => {
      await pull(channelOrder());
      const { id } = await storedOrder();
      await staff((tx) => cancelOrders(tx, [id]));
      await pull(channelOrder({ cancelledAt: T0 }));
      // The order card says that the buyer cancelled it too.
      expect(await storedOrder()).toMatchObject({
         cancelledBy: 'STAFF',
         sourceCancelledAt: T0,
      });

      await pull(channelOrder());
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'STAFF',
         sourceCancelledAt: null,
      });
   });
});

/** A shipped order, recorded. */
const recordIt = async () => {
   await pull(channelOrder({ shipments: [parcel()] }));
   const { id } = await storedOrder();
   await record(id);
};

/** The channel's next version, with one of the two mugs left. */
const oneMugLeft = (shipments = [parcel()]) =>
   channelOrder({
      sourceUpdatedAt: later(1),
      positions: [{ ...mug, quantity: 1 }, spoon],
      shipments,
   });

describe('saveChannelOrders(), after recording', () => {
   it('ignores order data', async () => {
      await recordIt();
      await pull(
         channelOrder({
            sourceUpdatedAt: later(1),
            shipments: [parcel()],
            buyerNote: 'changed',
            positions: [{ ...mug, unitPrice: 1 }, spoon],
         }),
      );

      expect(await storedOrder()).toMatchObject({
         status: 'RECORDED',
         buyerNote: null,
         sourceUpdatedAt: later(1),
         positions: [{ unitPrice: 1800 }, { unitPrice: 500 }, {}],
      });
   });

   it.each<[string, Partial<ChannelOrder>]>([
      ['the buyer', { cancelledAt: later(1) }],
      ['the seller', { fulfillmentStatus: 'CANCELLED' }],
   ])('needs a refund when %s cancels, until it is taken back', async (_, cancelled) => {
      await pull(channelOrder());
      await record((await storedOrder()).id);
      const next = { sourceUpdatedAt: later(1) };

      // Repeating the pull changes nothing.
      for (const _pull of [1, 2]) {
         await pull(channelOrder({ ...next, ...cancelled }));
         const order = await storedOrder();

         expect(order).toMatchObject({ status: 'RECORDED', refunds: [] });
         expect(isRefundNeeded(order)).toBe(true);
      }

      await pull(channelOrder(next));
      expect(isRefundNeeded(await storedOrder())).toBe(false);
   });

   it('needs no refund for a cancellation staff overruled before', async () => {
      await pull(channelOrder({ cancelledAt: T0 }));
      const { id } = await storedOrder();
      await staff((tx) => restoreOrders(tx, [id]));
      await record(id);
      await pull(channelOrder({ cancelledAt: T0 }));

      expect(isRefundNeeded(await storedOrder())).toBe(false);
   });

   it('lets only staff refund items that were not shipped', async () => {
      await pull(channelOrder());
      const { id, positions } = await storedOrder();
      await record(id);
      await pull(oneMugLeft([]));
      const order = await storedOrder();

      expect(order).toMatchObject({ status: 'RECORDED', refunds: [] });
      expect(isRefundNeeded(order)).toBe(true);

      await staff((tx) =>
         refund(tx, {
            id: newId(),
            orderId: id,
            positionId: positions[0].id,
            amount: 1800,
            quantity: 1,
         }),
      );
      await pull(oneMugLeft([]));
      const refunded = await storedOrder();

      expect(refunded).toMatchObject({
         status: 'PARTIALLY_REFUNDED',
         refunds: [{ amount: 1800 }],
         positions: [{ title: 'Mug', removedQuantity: 1 }, {}, {}],
      });
      expect(isRefundNeeded(refunded)).toBe(false);
   });

   it('leaves alone a delivery staff did not refund', async () => {
      await pull(channelOrder());
      const order = await storedOrder();
      await record(order.id);

      for (const [position, quantity] of [
         [order.positions[0], 2],
         [order.positions[1], 1],
      ] as const) {
         await db.transaction((tx) =>
            refund(tx, {
               id: newId(),
               orderId: order.id,
               positionId: position.id,
               amount: position.unitPrice * quantity,
               quantity,
            }),
         );
      }

      await pull(nothingLeft(1));

      const refunded = await storedOrder();

      expect(refunded.status).toBe('PARTIALLY_REFUNDED');
      expect(refunded.refunds).toHaveLength(2);
   });

   it('asks staff to refund removed items that were shipped', async () => {
      await recordIt();
      await pull(oneMugLeft());
      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'RECORDED',
         fulfillment: { status: 'SHIPPED' },
         refunds: [],
         positions: [{ sourceQuantity: 1, removedQuantity: 0 }, {}, {}],
      });
      expect(isRefundNeeded(order)).toBe(true);

      const [{ id: positionId }] = order.positions;
      await db.transaction((tx) =>
         refund(tx, {
            id: newId(),
            orderId: order.id,
            positionId,
            amount: 1800,
            quantity: 1,
         }),
      );
      await pull(oneMugLeft());
      const refunded = await storedOrder();

      expect(refunded).toMatchObject({
         status: 'PARTIALLY_REFUNDED',
         fulfillment: { status: 'PARTIALLY_RETURNED' },
         refunds: [{ amount: 1800 }],
      });
      expect(isRefundNeeded(refunded)).toBe(false);

      // The mug never came back: the refund stays, and isn't asked for again.
      await db.transaction((tx) =>
         setReturnedItems(tx, { positions: [{ positionId, quantity: 0 }] }),
      );
      await pull(oneMugLeft());
      const undone = await storedOrder();

      expect(undone).toMatchObject({
         fulfillment: { status: 'SHIPPED' },
         refunds: [{ amount: 1800 }],
      });
      expect(isRefundNeeded(undone)).toBe(false);
   });

   it('asks staff when it was delivered without a shipment', async () => {
      await pull(channelOrder());
      const { id } = await storedOrder();
      await record(id);
      await db.transaction((tx) =>
         setDelivered(tx, { orderId: id, delivered: true }),
      );
      await pull(oneMugLeft([]));
      await pull(oneMugLeft([]));

      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'RECORDED',
         fulfillment: { status: 'DELIVERED' },
         refunds: [],
      });
      expect(isRefundNeeded(order)).toBe(true);
   });

   it('asks staff when the shipment was marked invalid', async () => {
      await recordIt();
      // The number disappears in the same pull, so the channel marks it.
      await pull(oneMugLeft([]));
      await pull(oneMugLeft([]));
      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'RECORDED',
         fulfillment: { status: 'PENDING' },
         refunds: [],
      });
      expect(isRefundNeeded(order)).toBe(true);

      await db.transaction((tx) =>
         refund(tx, {
            id: newId(),
            orderId: order.id,
            positionId: order.positions[0].id,
            amount: 1800,
            quantity: 1,
         }),
      );
      const refunded = await storedOrder();

      // Nothing is on its way, so there's nothing to come back.
      expect(refunded.positions[0]).toMatchObject({
         removedQuantity: 1,
         returnedQuantity: 0,
      });
      expect(isRefundNeeded(refunded)).toBe(false);
   });

   it('counts items shipped in the same pull as shipped', async () => {
      await pull(channelOrder());
      await record((await storedOrder()).id);
      await pull(oneMugLeft());
      const order = await storedOrder();

      expect(order.refunds).toEqual([]);
      expect(isRefundNeeded(order)).toBe(true);
   });

   it('needs no refund once the channel gives the items back', async () => {
      await recordIt();
      await pull(oneMugLeft());
      await pull(
         channelOrder({ sourceUpdatedAt: later(2), shipments: [parcel()] }),
      );

      expect(isRefundNeeded(await storedOrder())).toBe(false);
   });

   it('follows a recorded order through the lighter check', async () => {
      await recordIt();
      // Only what WAE still uses; the total no longer matches.
      const light = {
         externalId: 'order-1',
         sourceUpdatedAt: later(1),
         cancelledAt: null,
         total: -1,
         positions: [
            { externalId: 'line-1', quantity: 2 },
            { externalId: 'line-2', quantity: 1 },
         ],
         shipments: [],
         fulfillmentStatus: null,
      };

      await save(channelId, [light], ['order-1']);

      expect(await storedOrder()).toMatchObject({
         status: 'RECORDED',
         fulfillment: { status: 'PENDING' },
         importFailure: null,
      });
   });

   it('ignores the full check failing for a recorded order', async () => {
      await recordIt();
      await pull({ ...channelOrder({ sourceUpdatedAt: later(1) }), total: 1 });

      expect(await failureRows()).toEqual([]);
      // trackOrders finds it by its new date.
      expect(await trackedRows()).toMatchObject([
         { sourceUpdatedAt: later(1) },
      ]);

      // An older answer doesn't move it back.
      await pull({ ...channelOrder(), total: 1 });
      expect(await trackedRows()).toMatchObject([
         { sourceUpdatedAt: later(1) },
      ]);
   });
});

/** The order with a total that doesn't match its positions. */
const broken = (minutes = 0) => ({
   ...channelOrder({ sourceUpdatedAt: later(minutes) }),
   total: 1,
});

const dismiss = async () => {
   const [{ id }] = await failureRows();
   await db.transaction((tx) => dismissFailure(tx, { failureId: id }));
};

describe('saveChannelOrders(), failures', () => {
   it('keeps a new order that fails on the list, and tracks it', async () => {
      await pull(broken(), { ...channelOrder({ externalId: 'order-2' }) });

      expect(await db.select().from(ordersTable)).toHaveLength(1);
      expect(await failureRows()).toMatchObject([
         {
            externalId: 'order-1',
            reason: expect.stringContaining('Total'),
            dismissedAt: null,
         },
      ]);

      const rows = await trackedRows();
      const failed = rows.find((r) => r.externalId === 'order-1');

      expect(failed).toMatchObject({
         orderId: null,
         sourceUpdatedAt: T0,
         until: null,
      });
   });

   it('does not restart the window on every failed fetch', async () => {
      await pull(broken());
      const [first] = await failureRows();
      await pull(broken(1));
      const [second] = await failureRows();

      expect(second.createdAt).toEqual(first.createdAt);
      expect(await trackedRows()).toMatchObject([
         { sourceUpdatedAt: later(1) },
      ]);
   });

   it('clears the failure once the order passes', async () => {
      await pull(broken());
      await pull(channelOrder({ sourceUpdatedAt: later(1) }));

      expect(await failureRows()).toEqual([]);
      expect((await storedOrder()).trackedOrder?.until).toBeNull();
   });

   it('leaves a dismissed failure alone until the order changes', async () => {
      await pull(broken());
      await dismiss();
      await pull(broken());

      expect(await failureRows()).toMatchObject([
         { dismissedAt: expect.any(Date) },
      ]);
      expect(await trackedRows()).toEqual([]);

      const inAnHour = new Date(Date.now() + 60 * 60 * 1000);
      await pull({ ...broken(), sourceUpdatedAt: inAnHour });

      expect(await failureRows()).toMatchObject([{ dismissedAt: null }]);
      expect(await trackedRows()).toHaveLength(1);
   });

   it('ignores a cancelled order it never had', async () => {
      await pull({ ...broken(), cancelledAt: T0 });

      expect(await failureRows()).toEqual([]);
      expect(await trackedRows()).toEqual([]);
   });

   it('forgets a failed order once it is cancelled', async () => {
      await pull(broken());
      await pull({ ...broken(1), cancelledAt: T0 });

      expect(await failureRows()).toEqual([]);
      expect(await trackedRows()).toEqual([]);
   });

   it('reports a saved order that fails while cancelled', async () => {
      await pull(channelOrder());
      await pull({ ...broken(1), cancelledAt: T0 });

      expect(await failureRows()).toMatchObject([{ externalId: 'order-1' }]);
   });

   it('lists a recorded order whose parcels cannot be read', async () => {
      await pull(channelOrder());
      const { id } = await storedOrder();
      await record(id);
      // Only the order data fails, and that is frozen.
      await save(channelId, [broken(1)]);
      expect(await failureRows()).toEqual([]);

      const unreadable = {
         externalId: 'order-1',
         sourceUpdatedAt: later(2),
         cancelled: false,
         reason: 'Failed to obtain shipments.',
         recordedOrder: null,
      };
      await db.transaction((tx) =>
         saveChannelOrders(tx, {
            channelId,
            orders: [],
            recordedOrders: [],
            failures: [unreadable],
         }),
      );
      expect(await failureRows()).toMatchObject([
         { externalId: 'order-1', reason: 'Failed to obtain shipments.' },
      ]);

      await save(
         channelId,
         [channelOrder({ sourceUpdatedAt: later(3), shipments: [parcel()] })],
         ['order-1'],
      );
      expect(await failureRows()).toEqual([]);
      expect((await storedOrder()).fulfillment?.status).toBe('SHIPPED');
   });

   it('saves the parcels of a recorded order that fails otherwise', async () => {
      await pull(channelOrder());
      await record((await storedOrder()).id);
      await pull({ ...broken(1), shipments: [parcel()] });

      expect((await storedOrder()).fulfillment?.status).toBe('SHIPPED');
   });

   it('shows a cancellation and a parcel although the update fails', async () => {
      await pull(channelOrder());
      await pull({ ...broken(1), shipments: [parcel()] });
      expect((await storedOrder()).fulfillment?.status).toBe('SHIPPED');

      const cancelled = { ...broken(2), cancelledAt: T0 };
      await pull({ ...cancelled, shipments: [parcel()] });
      expect(isCancelledAfterShipping(await storedOrder())).toBe(true);

      await pull({ ...cancelled, sourceUpdatedAt: later(3) });
      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         cancelledBy: 'CHANNEL',
         importFailure: { dismissedAt: null },
      });
   });

   it('blocks recording a saved order while its update fails', async () => {
      await pull(channelOrder());
      await pull(broken(1));
      const order = await storedOrder();

      expect(order.importFailure).toMatchObject({ dismissedAt: null });
      expect(order.trackedOrder?.sourceUpdatedAt).toEqual(later(1));
      await expect(record(order.id)).rejects.toThrow("Can't record orders");
   });
});

it('saves a tracking number and a position a parcel repeats once', async () => {
   const { id } = await seedChannel({ externalId: 'repeats' });
   const number = { number: 'TRACK-1', carrier: 'INPOST' };
   await save(id, [
      channelOrder({
         shipments: [
            {
               externalId: 'parcel',
               trackingNumbers: [number, number],
               positions: [
                  { externalId: 'line-1', quantity: null },
                  { externalId: 'line-1', quantity: null },
               ],
            },
         ],
      }),
   ]);

   expect((await storedOrder()).shipments).toMatchObject([
      { trackingNumbers: [number], held: [{ title: 'Mug', quantity: 2 }] },
   ]);
});
