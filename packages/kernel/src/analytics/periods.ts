import type { Range } from './shop-time';
import { clockTimeOf, DAY_MS, dayStartOf, momentOf } from './shop-time';

export type Period = 'today' | 'week' | 'month';

/** The first of the month, `months` later. */
function monthStartOf(clockTime: number, months = 0): number {
   const date = new Date(clockTime);

   return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1);
}

const between = (start: number, end: number): Range => ({
   from: momentOf(start),
   to: momentOf(end),
});

/**
 * The periods that end at the moment, and the same part of the one before:
 * until the same time, as Polish clocks show it. Today is compared with the
 * same weekday a week ago, 7 days with the 7 before, and the month with the
 * same days of the last one, or all of it when it's shorter.
 */
export function periodsAt(
   at: Date,
): Record<Period, { current: Range; before: Range }> {
   const now = clockTimeOf(at);
   const today = dayStartOf(now);
   const month = monthStartOf(now);
   const lastMonth = monthStartOf(now, -1);
   const from = (start: number): Range => ({ from: momentOf(start), to: at });
   const weekAgo = now - 7 * DAY_MS;

   return {
      today: {
         current: from(today),
         before: between(today - 7 * DAY_MS, weekAgo),
      },
      week: {
         current: from(today - 6 * DAY_MS),
         before: between(today - 13 * DAY_MS, weekAgo),
      },
      month: {
         current: from(month),
         before: between(
            lastMonth,
            Math.min(lastMonth + (now - month), month),
         ),
      },
   };
}
