import type { Analytics, OfferSales, OfferStock } from '@wae/contract';
import type { Tx } from '@wae/db';
import type { Period } from '@wae/kernel';
import { periodsAt, shopDayStart } from '@wae/kernel';
import * as v from 'valibot';
import {
   readDeliveryNames,
   readRecordings,
   readRefunds,
   readSales,
   readSentAt,
   readSoldItems,
} from '../queries/orders';
import { readOffers, readReserved, readStockSyncedAt } from '../queries/stock';
import type { SoldOffer } from '../utils/offers';
import { lowStockOf, PACE_DAYS, soldOffers, stockOf } from '../utils/offers';
import {
   buyingRange,
   countDeliveries,
   isWithin,
   periodSales,
   recordingByDay,
   salesByDay,
   salesByHour,
   salesByWeekday,
} from '../utils/sales';

/** How many offers each list of best sellers has. */
const LISTED_OFFERS = 10;
/** How many of the best sellers are watched for running out of stock. */
const WATCHED_OFFERS = 20;
const RECORDING_DAYS = 14;

const byPeriod = <T>(of: (period: Period) => T): Record<Period, T> => ({
   today: of('today'),
   week: of('week'),
   month: of('month'),
});

type Periods = ReturnType<typeof periodsAt>;

async function readOfferNumbers(
   tx: Tx,
   at: Date,
   periods: Periods,
): Promise<Pick<Analytics, 'offers' | 'lowStock'>> {
   const pace = { from: shopDayStart(at, PACE_DAYS - 1), to: at };
   const { from } = periods.month.before;
   // On 1 March the last 30 days start before the first of last month.
   const items = await readSoldItems(tx, {
      from: from < pace.from ? from : pace.from,
      to: at,
   });
   const inPace = soldOffers(items, pace);
   const watched = inPace.slice(0, WATCHED_OFFERS);
   const listed = byPeriod((period) =>
      soldOffers(items, periods[period].current).slice(0, LISTED_OFFERS),
   );

   const ids = new Set(
      [watched, ...Object.values(listed)].flat().map(({ id }) => id),
   );
   const offers = await readOffers(tx, [...ids]);
   const reserved = await readReserved(tx);
   const unitsInPace = new Map(inPace.map(({ id, units }) => [id, units]));
   const stocks = new Map(
      offers.map((offer) => [
         offer.id,
         stockOf(offer, reserved, unitsInPace.get(offer.id) ?? 0),
      ]),
   );
   const withStock = <T extends SoldOffer>(
      sold: Array<T>,
   ): Array<{ sold: T; stock: OfferStock }> =>
      sold.flatMap((offer) => {
         const stock = stocks.get(offer.id);

         return stock ? [{ sold: offer, stock }] : [];
      });

   return {
      offers: byPeriod((period): Array<OfferSales> => {
         const before = new Map(
            soldOffers(items, periods[period].before).map((o) => [
               o.id,
               o.units,
            ]),
         );

         return withStock(listed[period]).map(({ sold, stock }) => ({
            ...stock,
            ...sold,
            unitsBefore: before.get(sold.id) ?? 0,
         }));
      }),
      lowStock: lowStockOf(withStock(watched).map(({ stock }) => stock)),
   };
}

export const getAnalyticsInputSchema = v.object({ at: v.date() });

/**
 * The numbers of the home page, worked out from the orders as they are now.
 * Nothing that happened at or after `at` counts; only the stock, and what's
 * reserved of it, is always the current one. Days and hours are Polish ones.
 */
export async function getAnalytics(
   tx: Tx,
   { at }: v.InferOutput<typeof getAnalyticsInputSchema>,
): Promise<Analytics> {
   const periods = periodsAt(at);
   // Every other period of the sales starts later.
   const twoMonths = { from: periods.month.before.from, to: at };
   const recordingRange = { from: shopDayStart(at, RECORDING_DAYS - 1), to: at };

   const sales = await readSales(tx, twoMonths);
   const refunds = await readRefunds(tx, twoMonths);
   const sentAt = await readSentAt(tx, twoMonths);
   const recordings = await readRecordings(tx, recordingRange);
   const deliveries = await readDeliveryNames(tx, periods.month.current);
   const salesDuring = (range: typeof twoMonths) =>
      sales.filter(({ placedAt }) => isWithin(placedAt, range));

   return {
      sales: byPeriod((period) => periodSales(sales, refunds, periods[period])),
      hours: salesByHour(salesDuring(periods.today.current)),
      days: salesByDay({ sales, refunds, sentAt }, twoMonths),
      recording: recordingByDay(recordings, recordingRange),
      ...(await readOfferNumbers(tx, at, periods)),
      stockSyncedAt: await readStockSyncedAt(tx),
      ordersByHour: salesByWeekday(salesDuring(buyingRange(at))),
      deliveries: countDeliveries(deliveries),
   };
}
