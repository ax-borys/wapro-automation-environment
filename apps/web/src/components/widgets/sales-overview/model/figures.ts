import type { Overview, Totals } from '@wae/contract';
import type { Period } from '@wae/kernel';
import { formatDuration, formatZloty, plural } from '@/lib/format';

export type FigureId =
   | 'sales'
   | 'orders'
   | 'average'
   | 'refunded'
   | 'recording'
   | 'sent';

export type Figure = {
   id: FigureId;
   name: string;
   /** null = there is none. */
   value: number | null;
   textOf: (value: number) => string;
   /** Where the orders behind it are. */
   href: string;
   /** What gives the value a meaning: a change, or a second number. */
   context:
      | { now: number; before: number; isLessBetter?: boolean }
      | string
      | null;
};

const HISTORY = '/orders/repository';

/** The price of an average order. 0 without orders. */
export const averageOf = ({ orders, revenue }: Totals): number =>
   orders ? revenue / orders : 0;

/**
 * The minutes from order to document, null = nothing was recorded. The two
 * moments come from different clocks, so a quick one can seem to take less
 * than no time.
 */
export const recordingTimeOf = (
   row: Overview['recording'][number] | undefined,
): number | null =>
   typeof row?.minutes === 'number' ? Math.max(0, row.minutes) : null;

/** null when there's nothing to compare. */
const recordingChange = (now: number | null, before: number | null) =>
   now === null || before === null ? null : { now, before, isLessBetter: true };

/**
 * The first four are for the period, the last two for today. `toSend` is how
 * many orders wait for a parcel, null = not known yet.
 */
export function figuresOf(
   { sales, recording, days }: Overview,
   period: Period,
   toSend: number | null,
): Array<Figure> {
   const { orders, revenue, before, refunded } = sales[period];
   const recordingTime = recordingTimeOf(recording.at(-1));
   // The same weekday a week ago.
   const timeBefore = recordingTimeOf(recording.at(-8));

   return [
      {
         id: 'sales',
         name: 'Sales',
         value: revenue,
         textOf: formatZloty,
         href: HISTORY,
         context: { now: revenue, before: before.revenue },
      },
      {
         id: 'orders',
         name: 'Orders',
         value: orders,
         textOf: String,
         href: HISTORY,
         context: { now: orders, before: before.orders },
      },
      {
         id: 'average',
         name: 'Average order',
         value: averageOf(sales[period]),
         textOf: formatZloty,
         href: HISTORY,
         context: { now: averageOf(sales[period]), before: averageOf(before) },
      },
      {
         id: 'refunded',
         name: 'Refunded',
         value: refunded.amount,
         textOf: formatZloty,
         href: HISTORY,
         context: plural(refunded.orders, 'order'),
      },
      {
         id: 'recording',
         name: 'Recorded in',
         value: recordingTime,
         textOf: formatDuration,
         href: '/orders/pending',
         context: recordingChange(recordingTime, timeBefore),
      },
      {
         id: 'sent',
         name: 'Sent today',
         value: days.at(-1)?.sent ?? 0,
         textOf: String,
         href: HISTORY,
         context: toSend === null ? null : `${toSend} to send`,
      },
   ];
}
