import type { Overview, Period } from '@/entities/overview';
import { formatDuration, formatZloty, plural } from '@/lib/format';

export type FigureId =
   | 'sales'
   | 'orders'
   | 'average'
   | 'refunded'
   | 'recording'
   | 'on-the-way';

export type Figure = {
   id: FigureId;
   name: string;
   value: string;
   /** Where the orders behind it are. */
   href: string;
   /** What gives the value a meaning: a change, or a second number. */
   context:
      | { now: number; before: number; isLessBetter?: boolean }
      | string;
};

const HISTORY = '/orders/repository';

/** The price of an average order. 0 without orders. */
export const averageOf = ({
   orders,
   revenue,
}: {
   orders: number;
   revenue: number;
}): number => (orders ? revenue / orders : 0);

/** The first four are for the period, the last two for now. */
export function figuresOf(
   { sales, recordingTimes, onTheWay, doneToday }: Overview,
   period: Period,
): Array<Figure> {
   const { orders, revenue, before, refunded } = sales[period];
   const recordingTime = recordingTimes.at(-1)?.value ?? 0;

   return [
      {
         id: 'sales',
         name: 'Sales',
         value: formatZloty(revenue),
         href: HISTORY,
         context: { now: revenue, before: before.revenue },
      },
      {
         id: 'orders',
         name: 'Orders',
         value: String(orders),
         href: HISTORY,
         context: { now: orders, before: before.orders },
      },
      {
         id: 'average',
         name: 'Average order',
         value: formatZloty(averageOf(sales[period])),
         href: HISTORY,
         context: { now: averageOf(sales[period]), before: averageOf(before) },
      },
      {
         id: 'refunded',
         name: 'Refunded',
         value: formatZloty(refunded.amount),
         href: HISTORY,
         context: plural(refunded.orders, 'order'),
      },
      {
         id: 'recording',
         name: 'Recorded in',
         value: formatDuration(recordingTime),
         href: '/orders/pending',
         context: {
            now: recordingTime,
            // The same weekday a week ago.
            before: recordingTimes.at(-8)?.value ?? 0,
            isLessBetter: true,
         },
      },
      {
         id: 'on-the-way',
         name: 'On the way',
         value: String(onTheWay),
         href: HISTORY,
         context: `${doneToday.delivered} arrived`,
      },
   ];
}
