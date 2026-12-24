import type { OfferSales, Overview } from '@wae/contract';
import { emptyOverview } from './empty-overview';

/** Wednesday, 14:20 in Poland. */
export const AT = new Date('2026-12-23T13:20:00Z');

const empty = emptyOverview(AT);

const mug: OfferSales = {
   id: 'mug',
   title: 'Mug',
   imgSrc: null,
   stock: 38,
   daysLeft: 19,
   units: 3,
   revenue: 6000,
   unitsBefore: 2,
};

/** Today's orders by hour, at 100.00 each. */
const ORDERS_BY_HOUR = new Map([
   [9, 2],
   [14, 1],
]);

/**
 * Every day before today has as many orders as its number in the month, at
 * 100.00 each, one refund and two parcels. Recording takes ten minutes for each
 * of the last 14 days, so 140 today.
 */
export const overviewFixture: Overview = {
   ...empty,
   sales: {
      today: {
         orders: 3,
         revenue: 30_000,
         before: { orders: 2, revenue: 25_000 },
         refunded: { orders: 1, amount: 5000 },
      },
      // 17 to 22 December, and today.
      week: {
         orders: 120,
         revenue: 1_200_000,
         before: { orders: 100, revenue: 900_000 },
         refunded: { orders: 4, amount: 20_000 },
      },
      month: {
         orders: 256,
         revenue: 2_560_000,
         before: { orders: 270, revenue: 2_700_000 },
         refunded: { orders: 14, amount: 70_000 },
      },
   },
   hours: empty.hours.map(({ hour }) => {
      const orders = ORDERS_BY_HOUR.get(hour) ?? 0;

      return { hour, orders, revenue: orders * 10_000 };
   }),
   days: empty.days.map(({ day }, i, { length }) => {
      const orders = i === length - 1 ? 3 : Number(day.slice(-2));

      return { day, orders, revenue: orders * 10_000, refunded: 1, sent: 2 };
   }),
   recording: empty.recording.map(({ day }, i) => ({
      day,
      orders: 5,
      minutes: (i + 1) * 10,
   })),
   offers: { today: [mug], week: [mug], month: [mug] },
   stockSyncedAt: new Date('2026-12-23T13:10:00Z'),
   deliveries: [{ name: 'Courier', orders: 256 }],
};
