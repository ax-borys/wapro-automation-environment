import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDb, db } from '@wae/db';
import type { Db } from '@wae/db';
import { getWorklist, saveChannelOrders } from '@wae/order';
import type { ChannelOrder } from '@wae/contract';
import type { User } from '@wae/allegro';
import { allegroJwt } from '@wae/allegro/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { convertOldDb } from './convert-old-db';
import { findOnlySeller } from './find-only-seller';

const DAY = Date.parse('2026-11-20T10:00:00.000Z');
const seller = { name: 'My Shop', login: 'shop' };

let dir: string;
let oldDb: Db;

beforeEach(async () => {
   dir = mkdtempSync(join(tmpdir(), 'wae-old-db-'));
   oldDb = createDb(join(dir, 'old.db'));
   await oldDb.$client.executeMultiple(
      readFileSync(join(import.meta.dirname, 'testing/old-schema.sql'), 'utf8'),
   );
   await oldDb.$client.executeMultiple(`
      INSERT INTO addresses VALUES (1, '00-001', 'Testowa 1', 'PL', 'Warszawa', NULL);
      INSERT INTO customers VALUES (1, NULL, 'Jan', 'Testowy', NULL, NULL, NULL, 'buyer-1', NULL);
      INSERT INTO recipients VALUES (1, 1, 'Jan', 'Testowy', NULL, NULL, '123456789', NULL);
      INSERT INTO deliveries VALUES (1, 1, 'WAW1', 'Paczkomat - WAW1', NULL, NULL), (2, 1, NULL, 'Kurier', NULL, NULL);
      INSERT INTO products (id, external_id, source, name, tax, stock) VALUES (7, 'p7', 'wapro', 'Trutka', 23, 5.5), (8, 'p8', 'wapro', 'Dostawa', 23, 0);
      INSERT INTO offers VALUES (1, '111', 'allegro', 'Oferta', 'https://a.allegroimg.com/original/x/y', 1),
         (2, 'delivery', 'allegro', 'Delivery', 'https://placehold.co/128x128', 0),
         (3, '333', 'allegro', 'Bez zdjęcia', 'https://placehold.co/128x128', 0);
      INSERT INTO items VALUES (1, 7, 2), (2, 8, 1);
      INSERT INTO orders (id, customer_id, recepient_id, delivery_id, external_id, source, status, total_to_pay, total_paid, payment_method, packages, requiredDocumentType, fulfilled_at, prepared_at, created_at, buyer_note) VALUES
         (1, 1, 1, 1, 'recorded', 'allegro', 'FULFILLED', 3299, 3299, 'PREPAID', 1, 'RECEIPT', ${DAY + 5}, ${DAY}, ${DAY + 1}, 'Hej'),
         (2, 1, 1, 2, 'cancelled', 'allegro', 'CANCELLED', 1000, 0, 'POSTPAID', 1, 'RECEIPT', NULL, ${DAY}, ${DAY + 1}, NULL),
         (3, 1, 1, 2, 'pending', 'allegro', 'PROCESSING', 1000, 1000, 'PREPAID', 1, 'INVOICE', NULL, ${DAY}, ${DAY + 1}, NULL);
      INSERT INTO receipts VALUES (1, 1, 'PR 1', 'W1', NULL, ${DAY + 5});
      INSERT INTO positions (receipt_id, order_id, offer_id, title, image_source, quantity, price) VALUES
         (1, 1, 1, 'Oferta', 'https://a.allegroimg.com/original/x/y', 2, 1000),
         (1, 1, 2, 'Delivery', 'https://placehold.co/128x128', 1, 1299),
         (NULL, 2, 1, 'Oferta', 'https://a.allegroimg.com/original/x/y', 1, 1000),
         (NULL, 3, 1, 'Oferta', 'https://a.allegroimg.com/original/x/y', 1, 1000);
   `);
});

afterEach(() => {
   oldDb.$client.close();
   rmSync(dir, { recursive: true, force: true });
});

const convert = () => db.transaction((tx) => convertOldDb(oldDb, tx, seller));
const savedOrders = () =>
   db.transaction((tx) => getWorklist(tx, { finishedSince: new Date(0) }));

/** What Allegro says about an old order in the first sync after moving. */
const channelOrder = (externalId: string): ChannelOrder => ({
   externalId,
   placedAt: new Date(DAY),
   sourceUpdatedAt: new Date(DAY),
   cancelledAt: null,
   fulfillmentStatus: 'READY',
   requiredDocumentType: 'RECEIPT',
   paymentType: 'PREPAID',
   buyerNote: null,
   sellerNote: null,
   total: 2299,
   buyer: {
      externalId: 'buyer-1',
      firstName: 'Jan',
      lastName: 'Testowy',
      companyName: null,
      email: null,
      phoneNumber: null,
      address: null,
   },
   recipient: {
      firstName: 'Jan',
      lastName: 'Testowy',
      companyName: null,
      email: null,
      phoneNumber: null,
      address: {
         street: 'Testowa 1',
         postalCode: '00-001',
         city: 'Warszawa',
         countryCode: 'PL',
      },
   },
   delivery: {
      method: { externalId: 'inpost', name: 'InPost' },
      pickupPoint: null,
      cost: 1299,
      packages: 1,
   },
   payments: [],
   positions: [
      {
         externalId: 'line-1',
         offerExternalId: '111',
         title: 'Oferta',
         imgSrc: null,
         quantity: 1,
         unitPrice: 1000,
      },
   ],
   shipments: [],
});

describe('convertOldDb()', () => {
   it('keeps offers linked, with pictures a sync will not see as new', async () => {
      await convert();

      const offers = await db.query.offersTable.findMany({
         orderBy: { externalId: 'asc' },
      });
      const items = await db.query.itemsTable.findMany();

      expect(offers).toMatchObject([
         {
            externalId: '111',
            imgSrc: 'https://a.allegroimg.com/s128b/x/y',
            approved: true,
         },
         { externalId: '333', imgSrc: null, approved: false },
      ]);
      expect(items).toMatchObject([{ offerId: offers[0].id, quantity: 2 }]);
   });

   it('counts the channel as connected since it was made', async () => {
      await convert();

      const channel = await db.query.channelsTable.findFirst();

      expect(channel?.connectedAt).toEqual(channel?.createdAt);
   });

   it('copies a recorded order with its document', async () => {
      await convert();

      const order = (await savedOrders()).find(
         (o) => o.externalId === 'recorded',
      );

      expect(order).toMatchObject({
         status: 'RECORDED',
         total: 3299,
         recordedAt: new Date(DAY + 5),
         buyerNote: 'Hej',
         receipt: { number: 'PR 1', fiscalNumber: 'W1' },
         payments: [{ status: 'PAID', amount: 3299 }],
         fulfillment: { pickupPoint: { externalId: 'WAW1' } },
      });
      expect(order?.positions).toHaveLength(2);
   });

   it('leaves pending orders to the sync and names their invoices', async () => {
      const { copied, pendingInvoices } = await convert();

      expect(copied).toMatchObject({ finishedOrders: 2, pendingLeftForSync: 1 });
      expect(pendingInvoices).toEqual(['pending']);
   });

   it('survives the first sync: nothing is recorded or refunded twice', async () => {
      await convert();
      const channel = await db.query.channelsTable.findFirst();

      await db.transaction((tx) =>
         saveChannelOrders(tx, {
            channelId: channel?.id ?? '',
            orders: ['recorded', 'cancelled', 'pending'].map(channelOrder),
            recordedOrders: [],
            failures: [],
         }),
      );

      const orders = new Map(
         (await savedOrders()).map((order) => [order.externalId, order]),
      );

      expect(orders.size).toBe(3);
      expect(orders.get('recorded')).toMatchObject({
         status: 'RECORDED',
         total: 3299,
         refunds: [],
         fulfillment: { status: 'READY' },
      });
      expect(orders.get('cancelled')).toMatchObject({
         status: 'CANCELLED',
         total: 2299,
      });
      expect(orders.get('cancelled')?.positions).toHaveLength(2);
      expect(orders.get('pending')?.status).toBe('PENDING');
   });

   it('counts every item as sent once a parcel comes', async () => {
      await convert();
      const channel = await db.query.channelsTable.findFirst();
      const incoming = channelOrder('recorded');

      await db.transaction((tx) =>
         saveChannelOrders(tx, {
            channelId: channel?.id ?? '',
            orders: [
               {
                  ...incoming,
                  shipments: [
                     {
                        externalId: 'parcel',
                        trackingNumbers: [{ number: 'T1', carrier: 'INPOST' }],
                        positions: incoming.positions.map(
                           ({ externalId }) => ({ externalId, quantity: null }),
                        ),
                     },
                  ],
               },
            ],
            recordedOrders: [],
            failures: [],
         }),
      );

      const order = (await savedOrders()).find(
         (o) => o.externalId === 'recorded',
      );

      expect(order?.fulfillment?.status).toBe('SHIPPED');
      expect(order?.shipments[0].items).toMatchObject([
         { channelQuantity: null, staffQuantity: null },
      ]);
   });

   it('reads a database from before the order notes', async () => {
      await oldDb.$client.executeMultiple(
         'ALTER TABLE orders DROP COLUMN buyer_note; ALTER TABLE orders DROP COLUMN seller_note;',
      );

      await expect(convert()).resolves.toBeDefined();
   });
});

const tokenFileOf = (users: Array<Pick<User, 'name'> & Partial<User>>) =>
   JSON.stringify({
      state: { _users: Object.fromEntries(users.map((u) => [u.name, u])) },
   });

const tokenFile = (logins: Record<string, string | null>) =>
   tokenFileOf(
      Object.entries(logins).map(([name, allegroLogin]) => ({
         name,
         allegroLogin,
      })),
   );

describe('findOnlySeller()', () => {
   it('ignores accounts that never got connected', () => {
      expect(findOnlySeller(tokenFile({ Shop: 'shop', New: null }))).toEqual({
         name: 'Shop',
         login: 'shop',
      });
   });

   it('reads the login from the tokens of older accounts', () => {
      const old = { name: 'Old', accessToken: allegroJwt('old') };

      expect(findOnlySeller(tokenFileOf([old]))).toEqual({ name: 'Old', login: 'old' });
      expect(() =>
         findOnlySeller(
            tokenFileOf([old, { name: 'New', allegroLogin: 'new' }]),
         ),
      ).toThrow('there are 2');
   });

   it.each<Record<string, string | null>>([
      {},
      { A: null },
      { A: 'a', B: 'b' },
   ])('refuses %j', (logins) => {
      expect(() => findOnlySeller(tokenFile(logins))).toThrow('Exactly one');
   });
});
