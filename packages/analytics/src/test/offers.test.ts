import { db, ordersTable, positionsTable, productsTable } from '@wae/db';
import { newId } from '@wae/lib';
import { seedChannel } from '@wae/test';
import { eq } from 'drizzle-orm';
import {
   addOffer,
   addProduct,
   addRefund,
   addStockedOffer,
   analyticsAt,
   AT,
   link,
   minutesBefore,
   openShop,
   placeOrder,
} from './fixtures';
import type { NewOrder } from './fixtures';

const THIS_MORNING = new Date('2026-12-23T08:00:00Z');
const THIS_MONTH = new Date('2026-12-05T10:00:00Z');

const idsOf = (offers: Array<{ id: string }>) => offers.map(({ id }) => id);

describe('offers', () => {
   it('count the pieces the buyer pays for, whatever is refunded later', async () => {
      const shop = await openShop();
      const { id: offerId } = await addOffer(shop, 'Mug');
      const orderId = await placeOrder(shop, {
         placedAt: THIS_MORNING,
         items: [{ offerId, quantity: 5, removedQuantity: 1, unitPrice: 1800 }],
      });
      const sold = [
         {
            id: offerId,
            title: 'Mug',
            imgSrc: 'Mug.jpg',
            stock: null,
            daysLeft: null,
            units: 4,
            revenue: 7200,
            unitsBefore: 0,
         },
      ];

      expect((await analyticsAt()).offers).toEqual({
         today: sold,
         week: sold,
         month: sold,
      });

      // Recorded with 4, then one of them is refunded before it was sent.
      const [position] = await db
         .update(positionsTable)
         .set({ chargedQuantity: 4, removedQuantity: 2 })
         .where(eq(positionsTable.offerId, offerId))
         .returning();

      await db
         .update(ordersTable)
         .set({ status: 'PARTIALLY_REFUNDED', recordedAt: THIS_MORNING })
         .where(eq(ordersTable.id, orderId));
      await addRefund(orderId, THIS_MORNING, 1800, position.id);

      expect((await analyticsAt()).offers).toEqual({
         today: sold,
         week: sold,
         month: sold,
      });
   });

   it('are the 10 with the most units, then revenue, then by id', async () => {
      const shop = await openShop();
      const [older, newer] = [newId(), newId()].sort();
      // [units, price]; saved from the worst to the best.
      const sales: Array<[string, number, number]> = [
         ['Twelfth', 1, 90_000],
         ['Eleventh', 2, 100],
         ['Tenth', 3, 100],
         ['Ninth', 4, 100],
         ['Eighth', 5, 100],
         ['Seventh', 6, 100],
         ['Sixth', 7, 100],
         ['Fifth', 8, 100],
         ['Fourth', 9, 100],
         ['Third', 9, 200],
      ];
      const ids = new Map([
         ['Second', newer],
         ['First', older],
      ]);

      for (const [title, quantity, unitPrice] of [
         ...sales,
         ['Second', 10, 100] as const,
         ['First', 10, 100] as const,
      ]) {
         const offer = await addOffer(shop, title, ids.get(title));

         await placeOrder(shop, {
            placedAt: THIS_MONTH,
            items: [{ offerId: offer.id, quantity, unitPrice }],
         });
      }

      const { offers } = await analyticsAt();

      expect(offers.month.map(({ title }) => title)).toEqual([
         'First',
         'Second',
         'Third',
         'Fourth',
         'Fifth',
         'Sixth',
         'Seventh',
         'Eighth',
         'Ninth',
         'Tenth',
      ]);
      expect(offers.month[2]).toMatchObject({ units: 9, revenue: 1800 });
      expect(offers.today).toEqual([]);
      expect(offers.week).toEqual([]);
   });

   it('are compared with the same part of the period before', async () => {
      const shop = await openShop();
      const mug = await addOffer(shop, 'Mug');
      const cup = await addOffer(shop, 'Cup');
      const sell = (offerId: string, quantity: number, placedAt: string) =>
         placeOrder(shop, {
            placedAt: new Date(placedAt),
            items: [{ offerId, quantity }],
         });

      await sell(mug.id, 1, '2026-12-23T08:00:00Z');
      await sell(mug.id, 2, '2026-12-16T13:19:00Z');
      await sell(mug.id, 4, '2026-12-16T13:21:00Z'); // a week ago, but later
      await sell(mug.id, 8, '2026-11-05T10:00:00Z');
      await sell(cup.id, 3, '2026-11-05T10:00:00Z');

      const { offers } = await analyticsAt();

      expect(offers.today).toMatchObject([
         { id: mug.id, units: 1, unitsBefore: 2 },
      ]);
      expect(offers.week).toMatchObject([
         { id: mug.id, units: 1, unitsBefore: 2 },
      ]);
      expect(offers.month).toMatchObject([
         { id: mug.id, units: 7, unitsBefore: 8 },
      ]);
      expect([offers.today, offers.week, offers.month].map((o) => o.length))
         .toEqual([1, 1, 1]);
   });

   it('leave out one whose every piece was removed', async () => {
      const shop = await openShop();
      const { id: offerId } = await addOffer(shop, 'Mug');

      await placeOrder(shop, {
         placedAt: THIS_MORNING,
         items: [{ offerId, quantity: 2, removedQuantity: 2 }],
      });

      expect((await analyticsAt()).offers.today).toEqual([]);
   });
});

describe('stock', () => {
   it('is what pending orders leave, through every offer of the product', async () => {
      const shop = await openShop();
      const single = await addOffer(shop, 'Mug');
      const triple = await addOffer(shop, 'Three mugs');
      const { id: productId } = await addProduct(10);

      await link(single.id, productId, 1);
      await link(triple.id, productId, 3);
      await placeOrder(shop, {
         placedAt: THIS_MORNING,
         items: [{ offerId: single.id, quantity: 2 }],
      });
      await placeOrder(shop, {
         placedAt: THIS_MORNING,
         items: [{ offerId: triple.id }],
      });

      for (const status of ['RECORDED', 'CANCELLED'] as const) {
         await placeOrder(shop, {
            placedAt: THIS_MORNING,
            status,
            items: [{ offerId: single.id }, { offerId: triple.id }],
         });
      }

      const { today } = (await analyticsAt()).offers;

      expect(new Map(today.map((o) => [o.title, o.stock]))).toEqual(
         new Map([
            ['Mug', 5],
            ['Three mugs', 1],
         ]),
      );
   });

   it('is the current one, also when a pending order is newer or changed', async () => {
      const shop = await openShop();
      const mug = await addStockedOffer(shop, 'Mug', 10);

      await placeOrder(shop, {
         placedAt: THIS_MORNING,
         items: [{ offerId: mug.id, quantity: 3, removedQuantity: 1 }],
      });
      await placeOrder(shop, {
         placedAt: minutesBefore(AT, -60),
         items: [{ offerId: mug.id, quantity: 4 }],
      });

      // 2 left of the first order and 4 of the second are reserved.
      expect((await analyticsAt()).offers.today).toMatchObject([
         { units: 2, stock: 4 },
      ]);
   });

   it('is not known without a linked product, so never low', async () => {
      const shop = await openShop();
      const { id: offerId } = await addOffer(shop, 'Mug');

      await placeOrder(shop, { placedAt: THIS_MORNING, items: [{ offerId }] });

      const { offers, lowStock } = await analyticsAt();

      expect(offers.today).toMatchObject([
         { id: offerId, stock: null, daysLeft: null },
      ]);
      expect(lowStock).toEqual([]);
   });

   it('is as old as the latest sync', async () => {
      const latest = new Date('2026-12-23T13:15:00Z');

      await addProduct(1, latest);
      await addProduct(1, new Date('2026-12-23T13:00:00Z'));
      await addProduct(1);

      expect((await analyticsAt()).stockSyncedAt).toEqual(latest);
   });
});

describe('lowStock', () => {
   it('goes by the last 30 days, also at the start of a month', async () => {
      const shop = await openShop();
      const spoon = await addStockedOffer(shop, 'Spoon', 6);
      const mug = await addStockedOffer(shop, 'Mug', 0);
      const items = [spoon, mug].map(({ id }) => ({
         offerId: id,
         quantity: 30,
      }));

      for (const placedAt of [
         '2026-11-01T22:59:00Z', // 1 November, 23:59: a day too old
         '2026-11-01T23:00:00Z', // 2 November, 0:00
         '2026-11-30T10:00:00Z',
      ]) {
         await placeOrder(shop, {
            placedAt: new Date(placedAt),
            status: 'RECORDED',
            items,
         });
      }

      const analytics = await analyticsAt(new Date('2026-12-01T08:00:00Z'));

      expect(analytics.offers.month).toEqual([]);
      expect(analytics.lowStock).toEqual([
         {
            id: mug.id,
            title: 'Mug',
            imgSrc: 'Mug.jpg',
            stock: 0,
            daysLeft: 0,
         },
         {
            id: spoon.id,
            title: 'Spoon',
            imgSrc: 'Spoon.jpg',
            stock: 6,
            daysLeft: 3,
         },
      ]);
   });

   it('goes back into January on 1 March, unlike the days', async () => {
      const shop = await openShop();
      const mug = await addStockedOffer(shop, 'Mug', 6);

      for (const placedAt of [
         '2026-01-30T22:59:00Z', // 30 January, 23:59: a day too old
         '2026-01-30T23:00:00Z', // 31 January, 0:00
         '2026-02-10T10:00:00Z',
      ]) {
         await placeOrder(shop, {
            placedAt: new Date(placedAt),
            status: 'RECORDED',
            items: [{ offerId: mug.id, quantity: 30 }],
         });
      }

      const { lowStock, days, sales } = await analyticsAt(
         new Date('2026-03-01T11:00:00Z'),
      );

      // 60 units in 30 days. Without January it would last 6 days.
      expect(lowStock).toMatchObject([{ id: mug.id, stock: 6, daysLeft: 3 }]);
      expect(days).toHaveLength(29);
      expect(days[0].day).toBe('2026-02-01');
      expect(days.reduce((sum, { orders }) => sum + orders, 0)).toBe(1);
      expect(sales.month.orders).toBe(0);
   });

   it('watches only the 20 best sellers', async () => {
      const shop = await openShop();
      const [last, secondToLast] = [
         await addStockedOffer(shop, 'Sold least', 0),
         await addStockedOffer(shop, 'Sold a bit more', 0),
      ];
      const others = [];

      for (let i = 0; i < 19; i += 1) {
         others.push(await addStockedOffer(shop, `Offer ${i}`, 1000));
      }

      await placeOrder(shop, {
         placedAt: THIS_MONTH,
         status: 'RECORDED',
         items: [last, secondToLast, ...others].map(({ id }, i) => ({
            offerId: id,
            quantity: i + 1,
         })),
      });

      expect(idsOf((await analyticsAt()).lowStock)).toEqual([secondToLast.id]);
   });

   it('lists sold out offers first, then the ones that run out first', async () => {
      const shop = await openShop();
      const offers = [
         await addStockedOffer(shop, 'Four days', 4),
         await addStockedOffer(shop, 'Five days', 5),
         await addStockedOffer(shop, 'One day', 1),
         await addStockedOffer(shop, 'Sold out', 0),
      ];

      await placeOrder(shop, {
         placedAt: THIS_MONTH,
         status: 'RECORDED',
         items: offers.map(({ id }) => ({ offerId: id, quantity: 30 })),
      });

      expect(
         (await analyticsAt()).lowStock.map(({ title, daysLeft }) => [
            title,
            daysLeft,
         ]),
      ).toEqual([
         ['Sold out', 0],
         ['One day', 1],
         ['Four days', 4],
      ]);
   });
});

/** Every row of every table, as it is saved. */
async function everyRow() {
   const { rows: tables } = await db.$client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
   );
   const contents = [];

   for (const { name } of tables) {
      const { rows } = await db.$client.execute(`SELECT * FROM "${name}"`);

      contents.push([name, rows]);
   }

   return JSON.stringify(contents);
}

describe('getAnalytics()', () => {
   afterEach(() => {
      vi.unstubAllEnvs();
   });

   it('gives the same again, in any time zone, and writes nothing', async () => {
      const shop = await openShop();
      const mug = await addStockedOffer(shop, 'Mug', 6);
      const cup = await addOffer(shop, 'Cup');

      await seedChannel({ externalId: 'unused' });
      await db.update(productsTable).set({ syncedAt: THIS_MORNING });

      // At all hours, for two months.
      await db.transaction(async (tx) => {
         for (let i = 0; i < 60; i += 1) {
            const order: NewOrder = {
               placedAt: minutesBefore(AT, 1 + i * 1391),
               status: i % 2 ? 'RECORDED' : 'PENDING',
               shippedAt: i % 2 ? minutesBefore(AT, i * 700) : null,
               items: [
                  { offerId: mug.id, quantity: 1 + (i % 3) },
                  { offerId: cup.id },
               ],
            };
            const orderId = await placeOrder(shop, order, tx);

            if (i % 5 === 1) {
               const refundedAt = minutesBefore(AT, i * 500);

               await addRefund(orderId, refundedAt, 100, null, tx);
            }
         }
      });

      const before = await everyRow();
      const first = await analyticsAt();

      expect(before).toContain(mug.id);
      expect(first.sales.month.orders).toBeGreaterThan(0);
      expect(first.lowStock).not.toEqual([]);
      expect(await analyticsAt()).toEqual(first);

      for (const [timeZone, hour] of [
         ['UTC', 13],
         ['America/New_York', 8],
         ['Asia/Tokyo', 22],
      ] as const) {
         vi.stubEnv('TZ', timeZone);
         // The time zone of the process really changed.
         expect(AT.getHours()).toBe(hour);
         // Loaded again: a module could keep the time zone it started with.
         vi.resetModules();

         const { getAnalytics } = await import('../index');

         expect(
            await db.transaction((tx) => getAnalytics(tx, { at: AT })),
         ).toEqual(first);
      }

      expect(await everyRow()).toBe(before);
   });
});
