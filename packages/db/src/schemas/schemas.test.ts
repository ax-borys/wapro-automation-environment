import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDb, schemaSqlFile } from '../index';
import type { Db } from '../index';
import {
   addressesTable,
   channelsTable,
   contactsTable,
   deliveryMethodsTable,
   fulfillmentsTable,
   newId,
   offersTable,
   ordersTable,
   paymentsTable,
   pickupPointsTable,
   positionsTable,
   receiptsTable,
} from './index';

// Not useTestDb(): @wae/test depends on this package.
let dir: string;
let db: Db;
let channelId: string;

beforeAll(async () => {
   dir = mkdtempSync(join(tmpdir(), 'wae-db-'));
   db = createDb(join(dir, 'test.db'));
   await db.$client.executeMultiple(readFileSync(schemaSqlFile, 'utf8'));

   channelId = newId();
   await db.insert(channelsTable).values({
      id: channelId,
      type: 'ALLEGRO',
      externalId: 'account',
      name: 'Allegro',
   });
});

afterAll(() => {
   db.$client.close();
   rmSync(dir, { recursive: true, force: true });
});

/** Values of a guest's pending order. */
async function orderValues(
   overrides: Partial<typeof ordersTable.$inferInsert> = {},
) {
   const buyerId = newId();
   await db.insert(contactsTable).values({ id: buyerId, firstName: 'Anna' });

   return {
      id: newId(),
      channelId,
      externalId: newId(),
      requiredDocumentType: 'RECEIPT' as const,
      paymentType: 'PREPAID' as const,
      buyerId,
      total: 4599,
      deliveryCost: 999,
      placedAt: new Date(),
      sourceUpdatedAt: new Date(),
      sourceFingerprint: '',
      ...overrides,
   };
}

/** Expects the insert to break the constraint the database names in its error. */
const expectRefused = (insert: Promise<unknown>, constraint: string) =>
   expect(insert).rejects.toHaveProperty(
      'cause.message',
      expect.stringContaining(constraint),
   );

describe('schemas', () => {
   it('reads a whole order back through the relations', async () => {
      const order = await orderValues();
      const [addressId, offerId, deliveryMethodId, pickupPointId] = [
         newId(),
         newId(),
         newId(),
         newId(),
      ];

      await db.insert(addressesTable).values({
         id: addressId,
         street: 'Testowa 1',
         postalCode: '00-001',
         city: 'Warszawa',
         countryCode: 'PL',
      });
      await db.insert(ordersTable).values(order);
      await db.insert(offersTable).values({
         id: offerId,
         channelId,
         externalId: 'offer',
         title: 'Mug',
         imgSrc: '',
      });
      await db.insert(positionsTable).values({
         orderId: order.id,
         offerId,
         externalId: 'line',
         title: 'Mug',
         imgSrc: '',
         quantity: 2,
         unitPrice: 1800,
      });
      await db
         .insert(paymentsTable)
         .values({ orderId: order.id, status: 'PENDING', amount: 4599 });
      await db.insert(deliveryMethodsTable).values({
         id: deliveryMethodId,
         channelId,
         externalId: 'locker',
         name: 'Locker',
      });
      await db
         .insert(pickupPointsTable)
         .values({ id: pickupPointId, externalId: 'WAW1', addressId });
      await db.insert(fulfillmentsTable).values({
         orderId: order.id,
         status: 'READY',
         recipientId: order.buyerId,
         deliveryMethodId,
         pickupPointId,
      });

      expect(
         await db.query.ordersTable.findFirst({
            where: { id: order.id },
            with: {
               channel: true,
               buyer: true,
               receipt: true,
               payments: true,
               positions: { with: { offer: { with: { items: true } } } },
               fulfillment: {
                  with: {
                     recipient: true,
                     deliveryMethod: { with: { product: true } },
                     pickupPoint: { with: { address: true } },
                  },
               },
            },
         }),
      ).toMatchObject({
         status: 'PENDING',
         buyerExternalId: null,
         channel: { type: 'ALLEGRO' },
         buyer: { firstName: 'Anna' },
         receipt: null,
         payments: [{ amount: 4599, refundedAmount: 0 }],
         positions: [{ quantity: 2, offer: { title: 'Mug', items: [] } }],
         fulfillment: {
            recipient: { firstName: 'Anna' },
            deliveryMethod: { name: 'Locker', product: null },
            pickupPoint: { address: { city: 'Warszawa' } },
         },
      });
   });

   it.each([
      ['RECORDED', 'orders_recorded_at'],
      ['CANCELLED', 'orders_cancelled_at'],
   ] as const)('refuses a %s order without its date', async (status, name) => {
      const order = await orderValues({ status });

      await expectRefused(
         db.insert(ordersTable).values(order),
         name,
      );
   });

   it('refuses the same channel order twice', async () => {
      await db
         .insert(ordersTable)
         .values(await orderValues({ externalId: 'same' }));
      const again = await orderValues({ externalId: 'same' });

      await expectRefused(
         db.insert(ordersTable).values(again),
         'orders.channel_id, orders.external_id',
      );
   });

   it('refuses a second receipt for an order', async () => {
      const order = await orderValues();
      await db.insert(ordersTable).values(order);
      await db
         .insert(receiptsTable)
         .values({ orderId: order.id, number: 'R1', fiscalNumber: 'F1' });

      await expectRefused(
         db
            .insert(receiptsTable)
            .values({ orderId: order.id, number: 'R2', fiscalNumber: 'F2' }),
         'receipts.order_id',
      );
   });

   it('refuses to refund more than the payment', async () => {
      const order = await orderValues();
      await db.insert(ordersTable).values(order);

      await expectRefused(
         db.insert(paymentsTable).values({
            orderId: order.id,
            status: 'REFUNDED',
            amount: 100,
            refundedAmount: 101,
         }),
         'payments_refunded_amount',
      );
   });

   it('refuses an order of an unknown channel', async () => {
      const order = await orderValues({ channelId: newId() });

      await expectRefused(
         db.insert(ordersTable).values(order),
         'FOREIGN KEY',
      );
   });
});
