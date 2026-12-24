import type { Analytics, PeriodSales, Totals } from '@wae/contract';
import type { Range } from '@wae/kernel';
import {
   shopDayOf,
   shopDaysBetween,
   shopDayStart,
   shopHourOf,
} from '@wae/kernel';
import { median, toSeconds, uniqueBy } from '@wae/lib';
import type { EnteredRefund, Recording, Sale } from '../queries/orders';

const MINUTE_MS = toSeconds('1m') * 1000;

export const isWithin = (date: Date, { from, to }: Range): boolean =>
   date >= from && date < to;

const totalsOf = (sales: Array<Sale>): Totals => ({
   orders: sales.length,
   revenue: sales.reduce((sum, { total }) => sum + total, 0),
});

export function periodSales(
   sales: Array<Sale>,
   refunds: Array<EnteredRefund>,
   { current, before }: { current: Range; before: Range },
): PeriodSales {
   const entered = refunds.filter((r) => isWithin(r.createdAt, current));

   return {
      ...totalsOf(sales.filter((s) => isWithin(s.placedAt, current))),
      before: totalsOf(sales.filter((s) => isWithin(s.placedAt, before))),
      refunded: {
         orders: new Set(entered.map((r) => r.orderId)).size,
         amount: entered.reduce((sum, { amount }) => sum + amount, 0),
      },
   };
}

/** Today's sales, by hour. */
export function salesByHour(sales: Array<Sale>): Analytics['hours'] {
   const hours = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      orders: 0,
      revenue: 0,
   }));

   for (const { placedAt, total } of sales) {
      const row = hours[shopHourOf(placedAt)];

      row.orders += 1;
      row.revenue += total;
   }

   return hours;
}

/** How many of the dates are on each day. */
function countByDay(dates: Array<Date>): Map<string, number> {
   const counts = new Map<string, number>();

   for (const date of dates) {
      const day = shopDayOf(date);

      counts.set(day, (counts.get(day) ?? 0) + 1);
   }

   return counts;
}

/** The days of the range, the one it ends in included, whatever is in them. */
export function salesByDay(
   { sales, refunds, sentAt }: {
      sales: Array<Sale>;
      refunds: Array<EnteredRefund>;
      sentAt: Array<Date>;
   },
   { from, to }: Range,
): Analytics['days'] {
   const orders = countByDay(sales.map(({ placedAt }) => placedAt));
   const sent = countByDay(sentAt);
   // Two refunds of an order on one day are one refunded order.
   const refunded = countByDay(
      uniqueBy(refunds, (r) => `${shopDayOf(r.createdAt)} ${r.orderId}`).map(
         ({ createdAt }) => createdAt,
      ),
   );
   const revenue = new Map<string, number>();

   for (const { placedAt, total } of sales) {
      const day = shopDayOf(placedAt);

      revenue.set(day, (revenue.get(day) ?? 0) + total);
   }

   return shopDaysBetween(from, to).map((day) => ({
      day,
      orders: orders.get(day) ?? 0,
      revenue: revenue.get(day) ?? 0,
      refunded: refunded.get(day) ?? 0,
      sent: sent.get(day) ?? 0,
   }));
}

/** How long recording took on each day of the range. */
export function recordingByDay(
   recordings: Array<Recording>,
   { from, to }: Range,
): Analytics['recording'] {
   const waits = new Map<string, Array<number>>();

   for (const { placedAt, recordedAt } of recordings) {
      const day = shopDayOf(recordedAt);
      const ofDay = waits.get(day) ?? [];

      ofDay.push(recordedAt.getTime() - placedAt.getTime());
      waits.set(day, ofDay);
   }

   return shopDaysBetween(from, to).map((day) => {
      const ofDay = waits.get(day) ?? [];
      const middle = median(ofDay);

      return {
         day,
         orders: ofDay.length,
         minutes: middle === null ? null : Math.round(middle / MINUTE_MS),
      };
   });
}

const BUYING_DAYS = 28;

/** The whole days that buying hours are counted in: without today. */
export const buyingRange = (at: Date): Range => ({
   from: shopDayStart(at, BUYING_DAYS),
   to: shopDayStart(at),
});

/** Sales by weekday, Monday first, and hour. */
export function salesByWeekday(sales: Array<Sale>): Analytics['ordersByHour'] {
   const week = Array.from({ length: 7 }, () =>
      Array.from({ length: 24 }, () => 0),
   );

   for (const { placedAt } of sales) {
      // A day without a time is midnight in UTC. Sunday is 0 there.
      const weekday = (new Date(shopDayOf(placedAt)).getUTCDay() + 6) % 7;

      week[weekday][shopHourOf(placedAt)] += 1;
   }

   return week;
}

/** How often each delivery method was used, the most used first. */
export function countDeliveries(names: Array<string>): Analytics['deliveries'] {
   const counts = new Map<string, number>();

   for (const name of names) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
   }

   return (
      [...counts]
         .map(([name, orders]) => ({ name, orders }))
         // Not by the language of the process: it would change the order.
         .sort((a, b) => b.orders - a.orders || (a.name < b.name ? -1 : 1))
   );
}
