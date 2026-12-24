import type { Overview } from '@wae/contract';
import { periodsAt, shopDaysBetween, shopDayStart } from '@wae/kernel';

const RECORDING_DAYS = 14;

const NO_SALES = { orders: 0, revenue: 0 };
const NO_PERIOD_SALES = {
   ...NO_SALES,
   before: NO_SALES,
   refunded: { orders: 0, amount: 0 },
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/** What the API answers when nothing was ever sold, for the days until `at`. */
export const emptyOverview = (at: Date): Overview => ({
   calculatedAt: at,
   sales: {
      today: NO_PERIOD_SALES,
      week: NO_PERIOD_SALES,
      month: NO_PERIOD_SALES,
   },
   hours: HOURS.map((hour) => ({ hour, ...NO_SALES })),
   days: shopDaysBetween(periodsAt(at).month.before.from, at).map((day) => ({
      day,
      ...NO_SALES,
      refunded: 0,
      sent: 0,
   })),
   recording: shopDaysBetween(shopDayStart(at, RECORDING_DAYS - 1), at).map(
      (day) => ({ day, orders: 0, minutes: null }),
   ),
   offers: { today: [], week: [], month: [] },
   lowStock: [],
   stockSyncedAt: null,
   ordersByHour: Array.from({ length: 7 }, () => HOURS.map(() => 0)),
   deliveries: [],
});
