import { analyticsSchema } from '@wae/contract';
import { db, ordersTable, positionsTable, refundsTable } from '@wae/db';
import { eq } from 'drizzle-orm';
import * as v from 'valibot';
import {
   addOffer,
   addRefund,
   addStockedOffer,
   analyticsAt,
   AT,
   cancel,
   dayOf,
   minutesBefore,
   openShop,
   placeOrder,
} from './fixtures';

const NOTHING = { orders: 0, revenue: 0 };
const NO_SALES = {
   ...NOTHING,
   before: NOTHING,
   refunded: { orders: 0, amount: 0 },
};

/** 1 day = '…-01', and so on. */
const daysOf = (month: string, count: number) =>
   Array.from(
      { length: count },
      (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`,
   );

const totalOf = (rows: Array<{ orders: number; revenue: number }>) => ({
   orders: rows.reduce((sum, { orders }) => sum + orders, 0),
   revenue: rows.reduce((sum, { revenue }) => sum + revenue, 0),
});

it('gives zeros, with every row, for an empty database', async () => {
   const analytics = await analyticsAt();
   const days = [...daysOf('2026-11', 30), ...daysOf('2026-12', 23)];

   expect(days).toHaveLength(53);
   expect(analytics).toEqual({
      sales: { today: NO_SALES, week: NO_SALES, month: NO_SALES },
      hours: Array.from({ length: 24 }, (_, hour) => ({ hour, ...NOTHING })),
      days: days.map((day) => ({ day, ...NOTHING, refunded: 0, sent: 0 })),
      recording: days
         .slice(-14)
         .map((day) => ({ day, orders: 0, minutes: null })),
      offers: { today: [], week: [], month: [] },
      lowStock: [],
      stockSyncedAt: null,
      ordersByHour: Array.from({ length: 7 }, () =>
         Array.from({ length: 24 }, () => 0),
      ),
      deliveries: [],
   });
   expect(v.is(analyticsSchema, analytics)).toBe(true);
});

describe('sales', () => {
   it('are in the period they were placed in, or in the one before', async () => {
      const shop = await openShop();
      const place = (placedAt: string, total: number) =>
         placeOrder(shop, { placedAt: new Date(placedAt), total });

      await place('2026-12-23T08:00:00Z', 1);
      await place('2026-12-16T13:19:00Z', 20); // a week ago, 14:19
      await place('2026-12-16T13:21:00Z', 300); // a week ago, 14:21
      await place('2026-11-05T10:00:00Z', 4000);

      expect((await analyticsAt()).sales).toMatchObject({
         today: { orders: 1, revenue: 1, before: { orders: 1, revenue: 20 } },
         week: { orders: 1, revenue: 1, before: { orders: 1, revenue: 20 } },
         month: {
            orders: 3,
            revenue: 321,
            before: { orders: 1, revenue: 4000 },
         },
      });
   });

   it('are on the Polish day and hour', async () => {
      const shop = await openShop();

      await placeOrder(shop, {
         placedAt: new Date('2026-12-22T22:59:00Z'),
         total: 100,
      });
      await placeOrder(shop, {
         placedAt: new Date('2026-12-22T23:00:00Z'),
         total: 200,
      });

      const { days, hours, sales } = await analyticsAt();

      expect(dayOf(days, '2026-12-22')).toMatchObject({
         orders: 1,
         revenue: 100,
      });
      expect(dayOf(days, '2026-12-23')).toMatchObject({
         orders: 1,
         revenue: 200,
      });
      expect(hours[0]).toEqual({ hour: 0, orders: 1, revenue: 200 });
      expect(totalOf(hours)).toEqual({ orders: 1, revenue: 200 });
      expect(sales.today).toMatchObject({ orders: 1, revenue: 200 });
   });

   it('are all orders but the cancelled ones, with their full total', async () => {
      const shop = await openShop();
      const placedAt = new Date('2026-12-23T09:30:00Z');

      await placeOrder(shop, { placedAt, total: 100, status: 'PENDING' });
      await placeOrder(shop, { placedAt, total: 200, status: 'RECORDED' });
      await placeOrder(shop, { placedAt, total: 1600, status: 'CANCELLED' });
      await addRefund(
         await placeOrder(shop, {
            placedAt,
            total: 400,
            status: 'PARTIALLY_REFUNDED',
         }),
         placedAt,
         150,
      );
      await addRefund(
         await placeOrder(shop, { placedAt, total: 800, status: 'REFUNDED' }),
         placedAt,
         800,
      );

      const { sales, days, hours } = await analyticsAt();
      const all = { orders: 4, revenue: 1500 };

      expect(sales.today).toEqual({
         ...all,
         before: NOTHING,
         refunded: { orders: 2, amount: 950 },
      });
      expect(sales.week).toMatchObject(all);
      expect(sales.month).toMatchObject(all);
      expect(dayOf(days, '2026-12-23')).toMatchObject(all);
      expect(hours[10]).toEqual({ hour: 10, ...all });
   });

   it('lose an order that is cancelled later, everywhere', async () => {
      const shop = await openShop();
      const offer = await addStockedOffer(shop, 'Mug', 0);
      const before = await analyticsAt();
      const orderId = await placeOrder(shop, {
         placedAt: new Date('2026-12-22T09:15:00Z'),
         items: [{ offerId: offer.id }],
         total: 3000,
      });
      const counted = await analyticsAt();

      expect(counted.sales.week).toMatchObject({ orders: 1, revenue: 3000 });
      expect(counted.sales.month).toMatchObject({ orders: 1, revenue: 3000 });
      expect(dayOf(counted.days, '2026-12-22')).toMatchObject({ orders: 1 });
      expect(counted.offers.week).toMatchObject([{ id: offer.id, units: 1 }]);
      expect(counted.lowStock).toMatchObject([{ id: offer.id }]);
      expect(counted.ordersByHour[1][10]).toBe(1);
      expect(counted.deliveries).toEqual([{ name: 'Courier', orders: 1 }]);

      await cancel(orderId, new Date('2026-12-23T12:00:00Z'));

      expect(await analyticsAt()).toEqual(before);
   });

   it.each([
      ['at the moment itself', AT],
      ['after it', new Date('2026-12-23T14:20:00Z')],
   ])(
      'and the other numbers leave out what happened %s',
      async (_, later) => {
         const shop = await openShop();
         const placedAt = new Date('2026-12-23T08:00:00Z');
         const offer = await addOffer(shop, 'Mug');
         const items = [{ offerId: offer.id }];

         await placeOrder(shop, { placedAt, items, total: 3000 });

         const before = await analyticsAt();
         const orderId = await placeOrder(shop, { placedAt: later, items });

         await addRefund(orderId, later, 500);
         expect(await analyticsAt()).toEqual(before);

         // An order that counts, but nothing that happened to it later does.
         const [counted] = await db
            .select()
            .from(ordersTable)
            .where(eq(ordersTable.placedAt, placedAt));

         await db
            .update(ordersTable)
            .set({ status: 'RECORDED', recordedAt: later })
            .where(eq(ordersTable.id, counted.id));
         await addRefund(counted.id, later, 500);
         await placeOrder(shop, {
            placedAt: new Date('2026-10-05T08:00:00Z'),
            status: 'RECORDED',
            shippedAt: later,
         });

         expect(before.sales.today).toMatchObject({ orders: 1, revenue: 3000 });
         expect(await analyticsAt()).toEqual(before);
      },
   );

   it.each([
      ['in December', AT, '2026-11-30T23:00:00Z', '2026-12-16T23:00:00Z'],
      [
         'after summer time ended',
         new Date('2026-10-28T11:00:00Z'),
         '2026-09-30T22:00:00Z',
         '2026-10-21T22:00:00Z',
      ],
   ])('of the days and hours add up %s', async (_, at, month, week) => {
      const shop = await openShop();
      // About one every 13 hours, for more than two months.
      const placed = Array.from({ length: 120 }, (__, i) => ({
         placedAt: minutesBefore(at, 1 + i * 787),
         total: 100 + i,
         status: (['PENDING', 'RECORDED', 'CANCELLED', 'REFUNDED'] as const)[
            i % 4
         ],
      }));

      await db.transaction(async (tx) => {
         for (const order of placed) {
            await placeOrder(shop, order, tx);
         }
      });

      const { sales, days, hours } = await analyticsAt(at);
      const since = (start: string) =>
         totalOf(
            placed
               .filter(
                  ({ placedAt, status }) =>
                     status !== 'CANCELLED' && placedAt >= new Date(start),
               )
               .map(({ total }) => ({ orders: 1, revenue: total })),
         );
      const thisMonth = days.at(-1)?.day.slice(0, 7) ?? '';

      expect(sales.month).toMatchObject(since(month));
      expect(sales.week).toMatchObject(since(week));
      expect(sales.month.orders).toBeGreaterThan(sales.week.orders);
      expect(
         totalOf(days.filter(({ day }) => day.startsWith(thisMonth))),
      ).toEqual({ orders: sales.month.orders, revenue: sales.month.revenue });
      expect(totalOf(days.slice(-7))).toEqual({
         orders: sales.week.orders,
         revenue: sales.week.revenue,
      });
      expect(totalOf(days.slice(-1))).toEqual(totalOf(hours));
      expect(totalOf(hours)).toEqual({
         orders: sales.today.orders,
         revenue: sales.today.revenue,
      });
      expect(sales.today.orders).toBeGreaterThan(0);
   });
});

describe('refunds', () => {
   it('count when they were entered, and never lower the sales', async () => {
      const shop = await openShop();
      const offer = await addOffer(shop, 'Mug');
      const orderId = await placeOrder(shop, {
         placedAt: new Date('2026-10-10T10:00:00Z'),
         status: 'PARTIALLY_REFUNDED',
         items: [{ offerId: offer.id, quantity: 2 }],
      });
      const [{ id: positionId }] = await db
         .select()
         .from(positionsTable)
         .where(eq(positionsTable.offerId, offer.id));

      await placeOrder(shop, {
         placedAt: new Date('2026-12-23T08:00:00Z'),
         total: 7000,
      });

      const before = await analyticsAt();

      await addRefund(orderId, new Date('2026-12-23T09:00:00Z'), 2000, positionId);
      await addRefund(orderId, new Date('2026-12-23T10:00:00Z'), 500);

      const { sales, days } = await analyticsAt();
      const refunded = { orders: 1, amount: 2500 };

      expect(await db.select().from(refundsTable)).toHaveLength(2);
      expect(sales).toEqual({
         today: { ...before.sales.today, refunded },
         week: { ...before.sales.week, refunded },
         month: { ...before.sales.month, refunded },
      });
      expect(sales.today.revenue).toBe(7000);
      expect(days.filter((d) => d.refunded > 0)).toEqual([
         { day: '2026-12-23', orders: 1, revenue: 7000, refunded: 1, sent: 0 },
      ]);
   });

   it('of one order on two days count once in a period, and on both days', async () => {
      const shop = await openShop();
      const orderId = await placeOrder(shop, {
         placedAt: new Date('2026-12-10T10:00:00Z'),
         status: 'PARTIALLY_REFUNDED',
      });

      await addRefund(orderId, new Date('2026-12-22T10:00:00Z'), 100);
      await addRefund(orderId, new Date('2026-12-23T10:00:00Z'), 200);

      const { sales, days } = await analyticsAt();

      expect(sales.today.refunded).toEqual({ orders: 1, amount: 200 });
      expect(sales.week.refunded).toEqual({ orders: 1, amount: 300 });
      expect(dayOf(days, '2026-12-22').refunded).toBe(1);
      expect(dayOf(days, '2026-12-23').refunded).toBe(1);
   });
});

describe('recording', () => {
   const RECORDED_AT = new Date('2026-12-23T12:00:00Z');

   it('gives the median time to record the orders of a day', async () => {
      const shop = await openShop();
      const recordAfter = (minutes: number) =>
         placeOrder(shop, {
            status: 'RECORDED',
            placedAt: minutesBefore(RECORDED_AT, minutes),
            recordedAt: RECORDED_AT,
         });

      await recordAfter(600);
      await recordAfter(10);
      await recordAfter(20);
      expect((await analyticsAt()).recording.at(-1)).toEqual({
         day: '2026-12-23',
         orders: 3,
         minutes: 20,
      });

      await recordAfter(30);
      expect((await analyticsAt()).recording.at(-1)).toEqual({
         day: '2026-12-23',
         orders: 4,
         minutes: 25,
      });
   });

   it('is on the day of recording, the sale on the day of the order', async () => {
      const shop = await openShop();

      await placeOrder(shop, {
         status: 'RECORDED',
         placedAt: new Date('2026-12-01T10:00:00Z'),
         recordedAt: new Date('2026-12-22T10:00:00Z'),
      });

      const { recording, days } = await analyticsAt();

      expect(recording.filter(({ orders }) => orders > 0)).toEqual([
         { day: '2026-12-22', orders: 1, minutes: 21 * 24 * 60 },
      ]);
      expect(
         days.filter(({ orders }) => orders > 0).map(({ day }) => day),
      ).toEqual(['2026-12-01']);
   });

   it('keeps orders that were refunded since', async () => {
      const shop = await openShop();

      await placeOrder(shop, {
         status: 'REFUNDED',
         placedAt: minutesBefore(RECORDED_AT, 40),
         recordedAt: RECORDED_AT,
      });

      expect((await analyticsAt()).recording.at(-1)).toMatchObject({
         orders: 1,
         minutes: 40,
      });
   });
});

it('counts sent orders on the day their first parcel appeared', async () => {
   const shop = await openShop();
   const placedAt = new Date('2026-12-21T10:00:00Z');

   for (const shippedAt of [
      new Date('2026-12-23T09:00:00Z'),
      new Date('2026-12-22T09:00:00Z'),
      null,
   ]) {
      await placeOrder(shop, { placedAt, shippedAt, status: 'RECORDED' });
   }

   const { days } = await analyticsAt();

   expect(
      days.filter(({ sent }) => sent > 0).map(({ day, sent }) => [day, sent]),
   ).toEqual([
      ['2026-12-22', 1],
      ['2026-12-23', 1],
   ]);
});

describe('ordersByHour', () => {
   it('counts the last 28 whole days by weekday, without today', async () => {
      const shop = await openShop();
      const today = new Date('2026-12-23T09:15:00Z'); // 10:15

      // The 29th day back is too old.
      await db.transaction(async (tx) => {
         for (let daysAgo = 0; daysAgo <= 29; daysAgo += 1) {
            const placedAt = minutesBefore(today, daysAgo * 24 * 60);

            await placeOrder(shop, { placedAt }, tx);
         }
      });

      expect((await analyticsAt()).ordersByHour).toEqual(
         Array.from({ length: 7 }, () =>
            Array.from({ length: 24 }, (_, hour) => (hour === 10 ? 4 : 0)),
         ),
      );
   });

   it('starts the week on Monday', async () => {
      await placeOrder(await openShop(), {
         placedAt: new Date('2026-12-21T09:15:00Z'),
      });

      const { ordersByHour } = await analyticsAt();

      expect(ordersByHour.map((hours) => hours[10])).toEqual([
         1, 0, 0, 0, 0, 0, 0,
      ]);
   });
});

describe('deliveries', () => {
   it('count methods with the same name together, the most used first', async () => {
      const placedAt = new Date('2026-12-05T10:00:00Z');

      for (const name of ['DPD', 'InPost', 'InPost', 'DHL']) {
         await placeOrder(await openShop(name), { placedAt });
      }

      // Not this month's.
      await placeOrder(await openShop('Pickup'), {
         placedAt: new Date('2026-11-30T22:59:00Z'),
      });

      expect((await analyticsAt()).deliveries).toEqual([
         { name: 'InPost', orders: 2 },
         { name: 'DHL', orders: 1 },
         { name: 'DPD', orders: 1 },
      ]);
   });
});
