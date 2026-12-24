import type { Overview, Totals } from '@wae/contract';
import type { Period } from '@wae/kernel';
import { shopDayOf, shopHourOf } from '@wae/kernel';
import type { ChartColumn } from '@/components/ui/charts';
import {
   formatDay,
   formatDuration,
   formatZloty,
   plural,
} from '@/lib/format';
import type { FigureId } from './figures';
import { averageOf, recordingTimeOf } from './figures';

type Day = Overview['days'][number];

/** One hour or day of a period. */
type SalesPoint = Totals & Omit<ChartColumn, 'value' | 'text'>;

const during: Record<Period, string> = {
   today: 'today',
   week: 'in the last 7 days',
   month: 'this month',
};

/** The days of the daily charts that aren't for a period. */
const FOUR_WEEKS = 28;

const todayOf = ({ calculatedAt }: Overview): string => shopDayOf(calculatedAt);

const dayName = (day: string): string => formatDay(day, 'EEE, d MMM');

/** Only every fifth day fits under the axis of a longer time. */
const everyFifth = (day: string, i: number): string | null =>
   i % 5 ? null : formatDay(day, 'd');

/** The days of this month so far, and those of the whole month before. */
function monthsIn(overview: Overview) {
   const month = todayOf(overview).slice(0, 'YYYY-MM'.length);

   return {
      current: overview.days.filter(({ day }) => day.startsWith(month)),
      previous: overview.days.filter(({ day }) => !day.startsWith(month)),
   };
}

/** The period by hour or day. Together they are `sales[period]`. */
export function salesPointsOf(
   overview: Overview,
   period: Period,
): Array<SalesPoint> {
   if (period === 'today') {
      const currentHour = shopHourOf(overview.calculatedAt);

      return overview.hours.map(({ hour, orders, revenue }) => ({
         name: `${hour}:00–${hour + 1}:00`,
         tick: hour % 4 ? null : `${hour}:00`,
         isCurrent: hour === currentHour,
         orders,
         revenue,
      }));
   }

   const isWeek = period === 'week';
   const days = isWeek ? overview.days.slice(-7) : monthsIn(overview).current;

   return days.map(({ day, orders, revenue }, i) => ({
      name: dayName(day),
      tick: isWeek ? formatDay(day, 'EEE') : everyFifth(day, i),
      isCurrent: day === todayOf(overview),
      orders,
      revenue,
   }));
}

const ordersText = (count: number) => plural(count, 'order');

type ColumnsOfFigure = { title: string; columns: Array<ChartColumn> };

/** The columns of every figure but the sales, which have a chart of months. */
export function columnsChartOf(
   id: Exclude<FigureId, 'sales'>,
   overview: Overview,
   period: Period,
): ColumnsOfFigure {
   const ofPeriod = (
      valueOf: (totals: Totals) => number,
      textOf: (value: number) => string,
   ) =>
      salesPointsOf(overview, period).map(
         ({ orders, revenue, ...point }): ChartColumn => {
            const value = valueOf({ orders, revenue });

            return { ...point, value, text: textOf(value) };
         },
      );
   const ofDays = <T extends { day: string }>(
      days: Array<T>,
      columnOf: (day: T) => Pick<ChartColumn, 'value' | 'text'>,
   ) =>
      days.map(
         (row, i): ChartColumn => ({
            name: dayName(row.day),
            tick: everyFifth(row.day, i),
            isCurrent: row.day === todayOf(overview),
            ...columnOf(row),
         }),
      );
   const lastDays = overview.days.slice(-FOUR_WEEKS);

   switch (id) {
      case 'orders':
         return {
            title: `Orders ${during[period]}`,
            columns: ofPeriod(({ orders }) => orders, ordersText),
         };
      case 'average':
         return {
            title: `Average order ${during[period]}`,
            columns: ofPeriod(averageOf, formatZloty),
         };
      case 'refunded':
         return {
            title: 'Refunded orders, last 4 weeks',
            columns: ofDays(lastDays, ({ refunded }) => ({
               value: refunded,
               text: ordersText(refunded),
            })),
         };
      case 'recording':
         return {
            title: 'From order to document, last 14 days',
            columns: ofDays(overview.recording, (row) => {
               const minutes = recordingTimeOf(row);

               return {
                  value: minutes ?? 0,
                  text:
                     minutes === null
                        ? 'Nothing recorded'
                        : formatDuration(minutes),
               };
            }),
         };
      case 'sent':
         return {
            title: 'Orders sent, last 4 weeks',
            columns: ofDays(lastDays, ({ sent }) => ({
               value: sent,
               text: ordersText(sent),
            })),
         };
   }
}

type MonthSales = { name: string; values: Array<number> };

function addUp(values: Array<number>): Array<number> {
   let total = 0;

   return values.map((value) => (total += value));
}

const growthOf = (days: Array<Day>): MonthSales => ({
   name: days[0] ? formatDay(days[0].day, 'MMMM') : '',
   values: addUp(days.map(({ revenue }) => revenue)),
});

/** What was sold until the end of each day, this month and the whole last. */
export function salesByMonthOf(overview: Overview) {
   const { current, previous } = monthsIn(overview);

   return { current: growthOf(current), previous: growthOf(previous) };
}
