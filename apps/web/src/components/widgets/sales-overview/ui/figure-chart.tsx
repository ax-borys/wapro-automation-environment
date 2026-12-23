import { format } from 'date-fns';
import { BoardCell, BoardCellHeader } from '@/components/ui/board';
import type { ChartColumn } from '@/components/ui/charts';
import { ColumnsChart, GrowthChart } from '@/components/ui/charts';
import type {
   DailyValue,
   Overview,
   Period,
   SalesPoint,
} from '@/entities/overview';
import { formatDuration, formatZloty, plural } from '@/lib/format';
import type { FigureId } from '../model/figures';
import { averageOf } from '../model/figures';

const during: Record<Period, string> = {
   today: 'today',
   week: 'in the last 7 days',
   month: 'this month',
};

const orders = (count: number) => plural(count, 'order');

/** How the figure got there. */
export function FigureChart({
   id,
   overview,
   period,
   className,
}: {
   id: FigureId;
   overview: Overview;
   period: Period;
   className?: string;
}) {
   if (id === 'sales') {
      return <MonthsChart months={overview.months} className={className} />;
   }

   const { points } = overview.sales[period];
   const { title, columns } = {
      orders: {
         title: `Orders ${during[period]}`,
         columns: ofPeriod(points, (point) => point.orders, orders),
      },
      average: {
         title: `Average order ${during[period]}`,
         columns: ofPeriod(points, averageOf, formatZloty),
      },
      refunded: {
         title: 'Refunded orders by day',
         columns: ofDays(overview.refundedByDay, orders),
      },
      recording: {
         title: 'From order to document, last 14 days',
         columns: ofDays(overview.recordingTimes, formatDuration),
      },
      'on-the-way': {
         title: 'Orders sent by day',
         columns: ofDays(overview.sentByDay, orders),
      },
   }[id];

   return (
      <BoardCell className={className}>
         <BoardCellHeader title={title} />
         <ColumnsChart
            caption={title}
            columns={columns}
            className="mt-3 min-h-32 flex-1"
         />
      </BoardCell>
   );
}

const ofPeriod = (
   points: Array<SalesPoint>,
   valueOf: (point: SalesPoint) => number,
   textOf: (value: number) => string,
): Array<ChartColumn> =>
   points.map((point) => ({
      name: point.name,
      tick: point.tick,
      isCurrent: point.isCurrent,
      value: valueOf(point),
      text: textOf(valueOf(point)),
   }));

const ofDays = (
   days: Array<DailyValue>,
   textOf: (value: number) => string,
): Array<ChartColumn> =>
   days.map(({ date, value }, i) => ({
      name: format(date, 'EEE, d MMM'),
      tick: i % 5 ? null : format(date, 'd'),
      isCurrent: i === days.length - 1,
      value,
      text: textOf(value),
   }));

function MonthsChart({
   months: { current, previous },
   className,
}: Pick<Overview, 'months'> & { className?: string }) {
   const [month, monthBefore] = [current, previous].map((days) => ({
      name: days[0] ? format(days[0].date, 'MMMM') : '',
      values: addUp(days.map(({ value }) => value)),
   }));
   const title = `${month.name} against ${monthBefore.name}`;

   return (
      <BoardCell className={className}>
         <BoardCellHeader title={title} />
         <GrowthChart
            caption={`Sales so far, ${title}`}
            current={month}
            previous={monthBefore}
            nameOf={(i) => (i ? `Days 1–${i + 1}` : 'Day 1')}
            format={formatZloty}
            className="mt-2 min-h-40 flex-1"
         />
      </BoardCell>
   );
}

function addUp(values: Array<number>): Array<number> {
   let total = 0;

   return values.map((value) => (total += value));
}
