import {
   addressesTable,
   contactsTable,
   db,
   deliveryMethodsTable,
   importFailuresTable,
   offersTable,
   ordersTable,
   pickupPointsTable,
   positionsTable,
} from '@wae/db';
import { seedChannel } from '@wae/test';
import type { ChannelOrder } from '@wae/types';
import { eq } from 'drizzle-orm';
import {
   cancelOrders,
   changeRequiredDocumentType,
   fetchOrders,
   importOrders,
   parseChannelOrders,
   recordOrders,
   restoreOrders,
} from '../index';

const address = {
   street: 'Testowa 1',
   postalCode: '00-001',
   city: 'Warszawa',
   countryCode: 'PL',
};

const anna = {
   firstName: 'Anna',
   lastName: 'Nowak',
   companyName: null,
   email: null,
   phoneNumber: null,
};

const mug = {
   externalId: 'line-1',
   offerExternalId: 'offer-mug',
   title: 'Mug',
   imgSrc: 'mug.jpg',
   quantity: 2,
   unitPrice: 1800,
};

const spoon = {
   ...mug,
   externalId: 'line-2',
   offerExternalId: 'offer-spoon',
   title: 'Spoon',
   quantity: 1,
};

/** Two mugs and a delivery, ordered by a guest. */
const channelOrder = (overrides: Partial<ChannelOrder> = {}): ChannelOrder => ({
   externalId: 'order-1',
   placedAt: new Date('2026-12-20T10:00:00Z'),
   sourceUpdatedAt: new Date('2026-12-20T11:00:00Z'),
   cancelledAt: null,
   paymentType: 'PREPAID',
   buyer: { ...anna, externalId: null, address },
   recipient: { ...anna, address },
   delivery: {
      method: { externalId: 'courier', name: 'Courier' },
      cost: 999,
      packages: 1,
      pickupPoint: null,
   },
   positions: [mug],
   payments: [
      {
         externalId: 'payment-1',
         status: 'PAID',
         amount: 4599,
         refundedAmount: 0,
         paidAt: new Date('2026-12-20T10:01:00Z'),
      },
   ],
   fulfillmentStatus: 'READY',
   requiredDocumentType: 'RECEIPT',
   total: 4599,
   buyerNote: null,
   sellerNote: null,
   ...overrides,
});

const cancelledAt = new Date('2026-12-20T12:00:00Z');
/** Three mugs instead of two. */
const changed = {
   positions: [{ ...mug, quantity: 3 }],
   total: 6399,
} satisfies Partial<ChannelOrder>;

let channelId: string;

beforeEach(async () => {
   channelId = (await seedChannel()).id;
});

const run = (...input: Array<unknown>) =>
   db.transaction((tx) =>
      importOrders(tx, { channelId, ...parseChannelOrders(input) }),
   );

const storedOrder = async () => {
   const [order] = await db.transaction((tx) => fetchOrders(tx));
   return order;
};

const importAndRecord = async () => {
   await run(channelOrder());
   const { id } = await storedOrder();
   await db.transaction((tx) => recordOrders(tx, [id]));
   return id;
};

describe('importOrders()', () => {
   it('saves a new order with everything that belongs to it', async () => {
      await run(channelOrder());

      expect(await storedOrder()).toMatchObject({
         status: 'PENDING',
         channel: { id: channelId },
         buyerExternalId: null,
         buyer: { firstName: 'Anna', address },
         total: 4599,
         deliveryCost: 999,
         positions: [
            { externalId: 'line-1', quantity: 2, offer: { title: 'Mug' } },
         ],
         payments: [{ status: 'PAID', amount: 4599, refundedAt: null }],
         fulfillment: {
            status: 'READY',
            recipient: { address },
            deliveryMethod: { externalId: 'courier', productId: null },
            pickupPoint: null,
         },
      });
   });

   it('changes nothing when it is repeated', async () => {
      const pickupPoint = {
         externalId: 'WAW1',
         name: 'Locker',
         description: null,
         address,
      };
      const order = channelOrder({
         delivery: { ...channelOrder().delivery, pickupPoint },
      });
      // Stops the clock, so that updatedAt stays the same too.
      vi.useFakeTimers({ toFake: ['Date'] });

      await run(order);
      const before = await storedOrder();
      await run(order);

      expect(await storedOrder()).toEqual(before);
      vi.useRealTimers();
      expect(await db.select().from(contactsTable)).toHaveLength(2);
      expect(await db.select().from(pickupPointsTable)).toHaveLength(1);
      expect(await db.select().from(addressesTable)).toHaveLength(3);
   });

   it('keeps two guests apart', async () => {
      const piotr = { ...anna, firstName: 'Piotr' };
      await run(
         channelOrder(),
         channelOrder({
            externalId: 'order-2',
            buyer: { ...piotr, externalId: null, address },
         }),
      );

      const orders = await db.transaction((tx) => fetchOrders(tx));
      expect(new Set(orders.map((order) => order.buyer.firstName))).toEqual(
         new Set(['Anna', 'Piotr']),
      );
   });

   it('keeps orders with the same external id from two channels apart', async () => {
      await run(channelOrder());
      const other = await seedChannel({ externalId: 'account-2' });
      await db.transaction((tx) =>
         importOrders(tx, {
            channelId: other.id,
            ...parseChannelOrders([channelOrder()]),
         }),
      );

      expect(await db.select().from(ordersTable)).toHaveLength(2);
      expect(await db.select().from(offersTable)).toHaveLength(2);
   });

   it('updates a pending order: positions, buyer, delivery and notes', async () => {
      await run(channelOrder({ positions: [mug, spoon], total: 6399 }));
      await run(
         channelOrder({
            ...changed,
            sellerNote: 'Fragile',
            buyer: { ...anna, lastName: 'Kowalska', externalId: null, address },
            delivery: {
               ...channelOrder().delivery,
               method: { externalId: 'courier', name: 'Fast courier' },
            },
         }),
      );

      expect(await storedOrder()).toMatchObject({
         total: 6399,
         attentionReason: null,
         sellerNote: 'Fragile',
         buyer: { lastName: 'Kowalska' },
         positions: [{ externalId: 'line-1', quantity: 3 }],
         fulfillment: { deliveryMethod: { name: 'Fast courier' } },
      });
      expect(await db.select().from(positionsTable)).toHaveLength(1);
      expect(await db.select().from(deliveryMethodsTable)).toHaveLength(1);
   });

   it('removes the pickup point and address the channel no longer sends', async () => {
      await run(
         channelOrder({
            delivery: {
               ...channelOrder().delivery,
               pickupPoint: {
                  externalId: 'WAW1',
                  name: null,
                  description: null,
                  address,
               },
            },
         }),
      );
      await run(
         channelOrder({ buyer: { ...anna, externalId: null, address: null } }),
      );

      expect(await storedOrder()).toMatchObject({
         buyer: { address: null },
         fulfillment: { pickupPoint: null },
      });
      expect(await db.select().from(addressesTable)).toHaveLength(1);
   });

   it('ignores data older than what is stored', async () => {
      await run(channelOrder());
      await run(
         channelOrder({
            ...changed,
            sourceUpdatedAt: new Date('2026-12-20T09:00:00Z'),
         }),
      );

      expect(await storedOrder()).toMatchObject({ total: 4599 });
   });

   it("leaves the staff's document type alone, and otherwise follows the channel", async () => {
      await run(channelOrder());
      await run(channelOrder({ requiredDocumentType: 'INVOICE' }));
      const { id, requiredDocumentType } = await storedOrder();
      expect(requiredDocumentType).toBe('INVOICE');

      await db.transaction((tx) =>
         changeRequiredDocumentType(tx, {
            orderId: id,
            requiredDocumentType: 'RECEIPT',
         }),
      );
      await run(channelOrder({ requiredDocumentType: 'INVOICE' }));

      expect(await storedOrder()).toMatchObject({
         requiredDocumentType: 'RECEIPT',
      });
   });
});

describe('importOrders(), after recording', () => {
   it('keeps our copy and flags the change once', async () => {
      const id = await importAndRecord();
      await run(channelOrder(changed));

      expect(await storedOrder()).toMatchObject({
         total: 4599,
         positions: [{ quantity: 2 }],
         attentionReason: 'CHANGED_AFTER_RECORDING',
      });

      // Staff dealt with it.
      await db
         .update(ordersTable)
         .set({ attentionReason: null })
         .where(eq(ordersTable.id, id));
      await run(channelOrder(changed));

      expect(await storedOrder()).toMatchObject({ attentionReason: null });
   });

   it('still follows payments and shipping, without a flag', async () => {
      await importAndRecord();
      const [payment] = channelOrder().payments;
      await run(
         channelOrder({
            fulfillmentStatus: 'SHIPPED',
            payments: [
               {
                  ...payment,
                  status: 'PARTIALLY_REFUNDED',
                  refundedAmount: 500,
               },
            ],
         }),
      );

      expect(await storedOrder()).toMatchObject({
         status: 'RECORDED',
         attentionReason: null,
         payments: [{ refundedAmount: 500, refundedAt: expect.any(Date) }],
         fulfillment: { status: 'SHIPPED', shippedAt: expect.any(Date) },
      });
   });

   it('ignores a shipping status that goes back', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      await run(channelOrder({ fulfillmentStatus: 'SHIPPED' }));
      await run(channelOrder({ fulfillmentStatus: 'READY' }));

      expect(await storedOrder()).toMatchObject({
         fulfillment: { status: 'SHIPPED' },
      });
      expect(warn).toHaveBeenCalledOnce();
      warn.mockRestore();
   });
});

describe('importOrders(), cancelled on the channel', () => {
   it('saves a new order as cancelled, and leaves it restored by staff', async () => {
      await run(channelOrder({ cancelledAt }));
      const order = await storedOrder();

      expect(order).toMatchObject({
         status: 'CANCELLED',
         cancelledAt: expect.any(Date),
         sourceCancelledAt: cancelledAt,
         attentionReason: null,
      });
      expect(order.positions).toHaveLength(1);

      await db.transaction((tx) => restoreOrders(tx, [order.id]));
      await run(channelOrder({ cancelledAt }));

      expect(await storedOrder()).toMatchObject({ status: 'PENDING' });
   });

   it('cancels a pending order, but not again after staff restore it', async () => {
      await run(channelOrder());
      await run(channelOrder({ cancelledAt }));
      const { id, status, sourceCancelledAt } = await storedOrder();
      expect({ status, sourceCancelledAt }).toEqual({
         status: 'CANCELLED',
         sourceCancelledAt: cancelledAt,
      });

      await db.transaction((tx) => restoreOrders(tx, [id]));
      await run(channelOrder({ cancelledAt }));

      expect(await storedOrder()).toMatchObject({ status: 'PENDING' });
   });

   it('only flags a recorded order', async () => {
      await importAndRecord();
      await run(channelOrder({ cancelledAt }));

      expect(await storedOrder()).toMatchObject({
         status: 'RECORDED',
         attentionReason: 'CANCELLED_AFTER_RECORDING',
      });
   });

   it('does not reopen an order that staff cancelled', async () => {
      await run(channelOrder());
      const { id } = await storedOrder();
      await db.transaction((tx) => cancelOrders(tx, [id]));
      await run(channelOrder(changed));

      expect(await storedOrder()).toMatchObject({
         status: 'CANCELLED',
         total: 6399,
      });
   });
});

describe('orders that fail the checks', () => {
   it('skips them, keeps the reason, and clears it once they work', async () => {
      await run(
         channelOrder(),
         channelOrder({ externalId: 'order-2', total: 1 }),
      );

      expect(await db.select().from(ordersTable)).toHaveLength(1);
      expect(await db.select().from(importFailuresTable)).toMatchObject([
         {
            channelId,
            externalId: 'order-2',
            reason: 'Total must equal positions plus delivery',
         },
      ]);

      await run(channelOrder({ externalId: 'order-2' }));

      expect(await db.select().from(importFailuresTable)).toHaveLength(0);
   });

   const nameless = { ...anna, lastName: null };

   it.each<[string, Partial<ChannelOrder>]>([
      ['buyer', { buyer: { ...nameless, externalId: null, address } }],
      ['recipient', { recipient: { ...nameless, address } }],
      ['Position ids', { positions: [mug, mug], total: 8199 }],
      [
         'Refunded more',
         {
            payments: [{ ...channelOrder().payments[0], refundedAmount: 5000 }],
         },
      ],
   ])('names the problem: %s', (problem, overrides) => {
      const { orders, failures } = parseChannelOrders([
         channelOrder(overrides),
      ]);

      expect(orders).toHaveLength(0);
      expect(failures[0].reason).toContain(problem);
   });

   it('saves failures when no order works', async () => {
      await run(channelOrder({ total: 1 }));

      expect(await db.select().from(importFailuresTable)).toHaveLength(1);
   });

   it('throws when an order has no id', () => {
      expect(() => parseChannelOrders([{}])).toThrow();
   });
});
