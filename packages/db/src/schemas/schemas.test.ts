import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Row } from '@libsql/client';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId } from '@wae/lib';
import { createDb, isOldDb, migrateDb } from '../index';
import type { Db } from '../index';
import {
   addressesTable,
   channelsTable,
   contactsTable,
   deliveryMethodsTable,
   fulfillmentsTable,
   importFailuresTable,
   offersTable,
   ordersTable,
   paymentsTable,
   pickupPointsTable,
   positionsTable,
   receiptsTable,
   refundsTable,
   shipmentPositionsTable,
   shipmentsTable,
   trackedOrdersTable,
   trackingNumbersTable,
} from './index';

// Not useTestDb(): @wae/test depends on this package.
let dir: string;
let db: Db;
let channelId: string;

beforeAll(async () => {
   dir = mkdtempSync(join(tmpdir(), 'wae-db-'));
   db = createDb(join(dir, 'test.db'));
   await migrateDb(db);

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
      placedAt: new Date(),
      sourceUpdatedAt: new Date(),
      ...overrides,
   };
}

/** A saved order with one offer and one delivery method of the channel. */
async function seedOrderWithRefs() {
   const order = await orderValues();
   const [offerId, deliveryMethodId] = [newId(), newId()];
   await db.insert(ordersTable).values(order);
   await db.insert(offersTable).values({
      id: offerId,
      channelId,
      externalId: newId(),
      title: 'Mug',
      imgSrc: '',
   });
   await db.insert(deliveryMethodsTable).values({
      id: deliveryMethodId,
      channelId,
      externalId: newId(),
      name: 'Locker',
   });

   return { order, offerId, deliveryMethodId };
}

/** Expects the insert to break the constraint named in the database error. */
const expectRefused = (insert: Promise<unknown>, constraint: string) =>
   expect(insert).rejects.toHaveProperty(
      'cause.message',
      expect.stringContaining(constraint),
   );

describe('schemas', () => {
   it('reads a whole order back through the relations', async () => {
      const { order, offerId, deliveryMethodId } = await seedOrderWithRefs();
      const [addressId, pickupPointId, productId, deliveryId] = [
         newId(),
         newId(),
         newId(),
         newId(),
      ];
      const shipmentId = newId();

      await db.insert(addressesTable).values({
         id: addressId,
         street: 'Testowa 1',
         postalCode: '00-001',
         city: 'Warszawa',
         countryCode: 'PL',
      });
      await db.insert(positionsTable).values([
         {
            id: productId,
            orderId: order.id,
            kind: 'PRODUCT',
            offerId,
            externalId: 'line',
            title: 'Mug',
            quantity: 2,
            unitPrice: 1800,
         },
         {
            id: deliveryId,
            orderId: order.id,
            kind: 'DELIVERY',
            deliveryMethodId,
            title: 'Locker',
            quantity: 1,
            unitPrice: 999,
         },
      ]);
      await db
         .insert(paymentsTable)
         .values({
            id: newId(),
            orderId: order.id,
            status: 'PAID',
            amount: 4599,
         });
      await db
         .insert(pickupPointsTable)
         .values({ id: pickupPointId, externalId: 'WAW1', addressId });
      await db.insert(fulfillmentsTable).values({
         id: newId(),
         orderId: order.id,
         status: 'SHIPPED',
         channelStatus: 'READY',
         recipientId: order.buyerId,
         deliveryMethodId,
         pickupPointId,
      });
      await db
         .insert(shipmentsTable)
         .values({ id: shipmentId, orderId: order.id, externalId: 'parcel' });
      await db
         .insert(shipmentPositionsTable)
         .values({ id: newId(), shipmentId, positionId: productId });
      await db.insert(trackingNumbersTable).values({
         id: newId(),
         shipmentId,
         number: 'TRACK1',
         carrier: 'INPOST',
         source: 'CHANNEL',
         onChannel: true,
      });
      await db.insert(refundsTable).values([
         {
            id: newId(),
            orderId: order.id,
            positionId: productId,
            amount: 1800,
         },
         { id: newId(), orderId: order.id, amount: 500 },
      ]);
      await db.insert(trackedOrdersTable).values({
         id: newId(),
         channelId,
         externalId: order.externalId,
         orderId: order.id,
         sourceUpdatedAt: new Date(),
      });
      await db.insert(importFailuresTable).values({
         id: newId(),
         channelId,
         externalId: order.externalId,
         reason: 'Wrong total',
      });

      expect(
         await db.query.ordersTable.findFirst({
            where: { id: order.id },
            with: {
               channel: true,
               buyer: true,
               receipt: true,
               payments: true,
               importFailure: true,
               trackedOrder: true,
               refunds: { orderBy: { amount: 'asc' } },
               positions: {
                  orderBy: { kind: 'desc' },
                  with: {
                     offer: { with: { items: true } },
                     deliveryMethod: true,
                  },
               },
               shipments: { with: { items: true, trackingNumbers: true } },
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
         payments: [{ amount: 4599, status: 'PAID' }],
         importFailure: { reason: 'Wrong total', dismissedAt: null },
         trackedOrder: { orderId: order.id, until: null },
         refunds: [
            { positionId: null, amount: 500 },
            { positionId: productId, amount: 1800 },
         ],
         positions: [
            {
               kind: 'PRODUCT',
               removedQuantity: 0,
               offer: { title: 'Mug', items: [] },
               deliveryMethod: null,
               returnedQuantity: 0,
            },
            {
               kind: 'DELIVERY',
               offer: null,
               deliveryMethod: { name: 'Locker' },
            },
         ],
         shipments: [
            {
               externalId: 'parcel',
               items: [{ positionId: productId, staffQuantity: null }],
               trackingNumbers: [{ number: 'TRACK1', markedBy: null }],
            },
         ],
         fulfillment: {
            channelStatus: 'READY',
            recipient: { firstName: 'Anna' },
            deliveryMethod: { name: 'Locker', product: null },
            pickupPoint: { address: { city: 'Warszawa' } },
         },
      });
   });

   it('gives a new channel its default windows, in seconds', async () => {
      const [channel] = await db
         .insert(channelsTable)
         .values({
            id: newId(),
            type: 'SHOP',
            externalId: newId(),
            name: 'Shop',
         })
         .returning();

      expect(channel).toMatchObject({
         cancellationWindow: 24 * 60 * 60,
         retryWindow: 3 * 24 * 60 * 60,
         shippingWindow: 3 * 24 * 60 * 60,
      });
   });

   it.each([
      ['RECORDED', 'orders_recorded_at'],
      ['PARTIALLY_REFUNDED', 'orders_recorded_at'],
      ['REFUNDED', 'orders_recorded_at'],
      ['CANCELLED', 'orders_cancelled_at'],
   ] as const)('refuses a %s order without its date', async (status, name) => {
      const order = await orderValues({ status });

      await expectRefused(
         db.insert(ordersTable).values(order),
         name,
      );
   });

   it('refuses a cancelled order that does not say who did it', async () => {
      const order = await orderValues({
         status: 'CANCELLED',
         cancelledAt: new Date(),
      });

      await expectRefused(
         db.insert(ordersTable).values(order),
         'orders_cancelled_by',
      );
   });

   it.each([
      ['a cancellation without its date', { buyerCancellation: 'OPEN' }],
      ['a date without what became of it', { sourceCancelledAt: new Date() }],
   ] as const)('refuses %s', async (_, values) => {
      const order = await orderValues(values);

      await expectRefused(
         db.insert(ordersTable).values(order),
         'orders_source_cancelled_at',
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
         .values({
            id: newId(),
            orderId: order.id,
            number: 'R1',
            fiscalNumber: 'F1',
         });

      await expectRefused(
         db
            .insert(receiptsTable)
            .values({
               id: newId(),
               orderId: order.id,
               number: 'R2',
               fiscalNumber: 'F2',
            }),
         'receipts.order_id',
      );
   });

   it.each([
      ['a product without an offer', 'PRODUCT', false, false, 1],
      ['a product with a delivery method', 'PRODUCT', true, true, 1],
      ['a delivery without a delivery method', 'DELIVERY', false, false, 1],
      ['a delivery with an offer', 'DELIVERY', true, true, 1],
      ['a delivery of two', 'DELIVERY', false, true, 2],
   ] as const)(
      'refuses %s',
      async (_, kind, withOffer, withDeliveryMethod, quantity) => {
         const { order, offerId, deliveryMethodId } = await seedOrderWithRefs();

         await expectRefused(
            db.insert(positionsTable).values({
               id: newId(),
               orderId: order.id,
               kind,
               offerId: withOffer ? offerId : null,
               deliveryMethodId: withDeliveryMethod ? deliveryMethodId : null,
               title: 'Wrong',
               quantity,
               unitPrice: 100,
            }),
            'positions_kind',
         );
      },
   );

   it('refuses to remove more items than the position has', async () => {
      const { order, offerId } = await seedOrderWithRefs();

      await expectRefused(
         db.insert(positionsTable).values({
            id: newId(),
            orderId: order.id,
            kind: 'PRODUCT',
            offerId,
            title: 'Mug',
            quantity: 2,
            unitPrice: 100,
            removedQuantity: 3,
         }),
         'positions_removed_quantity',
      );
   });

   it.each([
      [
         'a mark without who made it',
         { markedAt: new Date() },
         'tracking_numbers_marked',
      ],
      [
         'the channel marking a staff number',
         { source: 'STAFF', markedAt: new Date(), markedBy: 'CHANNEL' },
         'tracking_numbers_channel_marks_own',
      ],
   ] as const)('refuses %s', async (_, values, constraint) => {
      const { order } = await seedOrderWithRefs();
      const shipmentId = newId();
      await db
         .insert(shipmentsTable)
         .values({ id: shipmentId, orderId: order.id });

      await expectRefused(
         db.insert(trackingNumbersTable).values({
            id: newId(),
            shipmentId,
            number: 'TRACK1',
            carrier: 'INPOST',
            source: 'CHANNEL',
            onChannel: true,
            ...values,
         }),
         constraint,
      );
   });

   it('refuses a refund of nothing', async () => {
      const { order } = await seedOrderWithRefs();

      await expectRefused(
         db
            .insert(refundsTable)
            .values({ id: newId(), orderId: order.id, amount: 0 }),
         'refunds_amount',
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

/** A database with only the migrations that came before the named one. */
async function dbFromBefore(migration: string): Promise<Db> {
   const all = join(import.meta.dirname, '../../drizzle');
   const before = join(dir, `before-${migration}`);
   const names = readdirSync(all).sort();
   const last = names.findIndex((name) => name.endsWith(`_${migration}`));

   for (const name of names.slice(0, last)) {
      cpSync(join(all, name), join(before, name), { recursive: true });
   }

   const old = createDb(join(dir, `${migration}.db`));
   await migrate(old, { migrationsFolder: before });

   return old;
}

/** Every row of every table, by table. */
async function allRows({ $client }: Db) {
   const { rows: tables } = await $client.execute(
      `SELECT name FROM sqlite_master WHERE type = 'table'
         AND name NOT LIKE 'sqlite_%' AND name <> '__drizzle_migrations'`,
   );
   const rows = new Map<string, Array<Row>>();

   for (const { name } of tables) {
      const table = String(name);
      const result = await $client.execute(
         `SELECT * FROM "${table}" ORDER BY rowid`,
      );

      rows.set(
         table,
         result.rows.map((row) => ({ ...row })),
      );
   }

   return rows;
}

describe('migrateDb()', () => {
   it('is safe to repeat', async () => {
      await expect(migrateDb(db)).resolves.toBeUndefined();
      expect(await isOldDb(db)).toBe(false);
   });

   it("keeps channels and what points to them, connected since they were created", async () => {
      const upgraded = await dbFromBefore('connected_at');
      const { $client } = upgraded;
      await $client.executeMultiple(`
         INSERT INTO channels (id, type, external_id, name, sync_cursor, last_synced_at, disabled_at, shipping_window, created_at, updated_at) VALUES
            ('a', 'ALLEGRO', 'a', 'A', 'cursor', 3000, NULL, 7, 1000, 4000),
            ('b', 'ALLEGRO', 'b', 'B', NULL, NULL, 5000, 8, 2000, 5000);
         INSERT INTO delivery_methods (id, channel_id, external_id, name, created_at, updated_at) VALUES
            ('method', 'a', 'courier', 'Courier', 1000, 1000);
      `);

      await migrateDb(upgraded);

      expect(
         await upgraded.query.channelsTable.findMany({ orderBy: { id: 'asc' } }),
      ).toMatchObject([
         {
            id: 'a',
            syncCursor: 'cursor',
            lastSyncedAt: new Date(3000),
            connectedAt: new Date(1000),
            createdAt: new Date(1000),
            updatedAt: new Date(4000),
            disabledAt: null,
            shippingWindow: 7,
         },
         {
            id: 'b',
            connectedAt: new Date(2000),
            createdAt: new Date(2000),
            disabledAt: new Date(5000),
            shippingWindow: 8,
         },
      ]);
      expect(await upgraded.query.deliveryMethodsTable.findMany()).toMatchObject([
         { id: 'method', channelId: 'a' },
      ]);
      expect((await $client.execute('PRAGMA foreign_key_check')).rows).toEqual(
         [],
      );
      $client.close();
   });

   it('remembers the cancellations that counted, and keeps the rest', async () => {
      const upgraded = await dbFromBefore('cancellations');
      const { $client } = upgraded;
      // Every table that points to an order has rows of each order.
      const ids = ['buyer', 'seller', 'both', 'staff', 'none', 'recorded'];
      const each = (row: (id: string) => string) =>
         ids.map((id) => `(${row(id)})`).join(', ');

      await $client.executeMultiple(`
         INSERT INTO channels (id, type, external_id, name, connected_at, created_at, updated_at) VALUES
            ('channel', 'ALLEGRO', 'a', 'A', 1, 1, 1);
         INSERT INTO contacts (id, first_name, created_at, updated_at) VALUES ('anna', 'Anna', 1, 1);
         INSERT INTO offers (id, channel_id, external_id, title, image_source) VALUES ('offer', 'channel', 'mug', 'Mug', '');
         INSERT INTO delivery_methods (id, channel_id, external_id, name, created_at, updated_at) VALUES
            ('method', 'channel', 'courier', 'Courier', 1, 1);
         INSERT INTO orders (id, channel_id, external_id, status, required_document_type, document_type_set_by_staff, payment_type, buyer_id, buyer_external_id, total, buyer_note, seller_note, placed_at, source_updated_at, recorded_at, cancelled_at, cancelled_by, source_cancelled_at, created_at, updated_at) VALUES
            ('buyer', 'channel', '1', 'CANCELLED', 'RECEIPT', 0, 'PREPAID', 'anna', 'login', 100, 'b', 's', 1, 2, NULL, 3, 'CHANNEL', 4, 5, 6),
            ('seller', 'channel', '2', 'CANCELLED', 'INVOICE', 1, 'POSTPAID', 'anna', NULL, 200, NULL, NULL, 1, 2, NULL, 3, 'CHANNEL', NULL, 5, 6),
            ('both', 'channel', '3', 'PENDING', 'RECEIPT', 0, 'PREPAID', 'anna', NULL, 300, NULL, NULL, 1, 2, NULL, NULL, NULL, 4, 5, 6),
            ('staff', 'channel', '4', 'CANCELLED', 'RECEIPT', 0, 'PREPAID', 'anna', NULL, 400, NULL, NULL, 1, 2, NULL, 3, 'STAFF', NULL, 5, 6),
            ('none', 'channel', '5', 'PENDING', 'RECEIPT', 0, 'PREPAID', 'anna', NULL, 500, NULL, NULL, 1, 2, NULL, NULL, NULL, NULL, 5, 6),
            ('recorded', 'channel', '6', 'RECORDED', 'RECEIPT', 0, 'PREPAID', 'anna', NULL, 600, NULL, NULL, 1, 2, 3, NULL, NULL, NULL, 5, 6);
         INSERT INTO positions (id, order_id, kind, offer_id, external_id, title, quantity, unit_price, restored_quantity, source_quantity, created_at, updated_at) VALUES
            ${each((id) => `'item-${id}', '${id}', 'PRODUCT', 'offer', 'line', 'Mug', 2, 50, 1, 0, 1, 1`)};
         INSERT INTO payments (id, order_id, status, amount, created_at, updated_at) VALUES
            ${each((id) => `'payment-${id}', '${id}', 'PAID', 100, 1, 1`)};
         INSERT INTO fulfillments (id, order_id, status, channel_status, recipient_id, delivery_method_id, created_at, updated_at) VALUES
            ${each((id) => `'shipping-${id}', '${id}', 'PENDING', ${id === 'seller' || id === 'both' ? "'CANCELLED'" : id === 'none' ? 'NULL' : "'READY'"}, 'anna', 'method', 1, 1`)};
         INSERT INTO shipments (id, order_id, external_id, created_at, updated_at) VALUES
            ${each((id) => `'parcel-${id}', '${id}', 'parcel', 1, 1`)};
         INSERT INTO shipment_positions (id, shipment_id, position_id, channel_quantity) VALUES
            ${each((id) => `'held-${id}', 'parcel-${id}', 'item-${id}', 2`)};
         INSERT INTO tracking_numbers (id, shipment_id, number, carrier, source, on_channel, created_at, updated_at) VALUES
            ${each((id) => `'number-${id}', 'parcel-${id}', 'TRACK', 'INPOST', 'CHANNEL', 1, 1, 1`)};
         INSERT INTO tracked_orders (id, channel_id, external_id, order_id, source_updated_at, created_at, updated_at) VALUES
            ${each((id) => `'tracked-${id}', 'channel', '${id}', '${id}', 2, 1, 1`)};
         INSERT INTO refunds (id, order_id, position_id, quantity, amount, created_at, updated_at) VALUES
            ('refund', 'recorded', 'item-recorded', 1, 50, 1, 1);
         INSERT INTO receipts (id, order_id, number, fiscal_number, created_at) VALUES ('receipt', 'recorded', 'P/1', 'W1', 1);
         INSERT INTO invoices (id, order_id, number, created_at) VALUES ('invoice', 'none', 'FV1', 1);
      `);
      const before = await allRows(upgraded);
      const orders = before.get('orders') ?? [];
      expect(orders).toHaveLength(ids.length);

      await migrateDb(upgraded);

      const byBuyer = new Set(['buyer', 'both']);
      const bySeller = new Set(['seller', 'both']);
      const expected = orders.map((order) => ({
         ...order,
         buyer_cancellation: byBuyer.has(String(order.id))
            ? 'COUNTED'
            : null,
         seller_cancellation: bySeller.has(String(order.id))
            ? 'COUNTED'
            : null,
      }));

      expect(await allRows(upgraded)).toEqual(before.set('orders', expected));
      expect((await $client.execute('PRAGMA foreign_key_check')).rows).toEqual(
         [],
      );
      // The other tables still point to the orders, and are checked again.
      await expect(
         $client.execute("DELETE FROM orders WHERE id = 'none'"),
      ).rejects.toThrow('FOREIGN KEY');
      $client.close();
   });

   it('refuses a database with the old structure', async () => {
      const old = createDb(join(dir, 'old.db'));
      await old.$client.execute('CREATE TABLE recipients (id integer)');

      await expect(migrateDb(old)).rejects.toThrow('old structure');
      old.$client.close();
   });
});
