import { toSeconds } from '@wae/lib';

/** `from` is included, `to` isn't. */
export type Range = { from: Date; to: Date };

export const DAY_MS = toSeconds('1d') * 1000;

/** Not Temporal: Node 24, which production runs, doesn't have it. */
const POLISH_CLOCK = new Intl.DateTimeFormat('en-GB', {
   timeZone: 'Europe/Warsaw',
   hourCycle: 'h23',
   year: 'numeric',
   month: 'numeric',
   day: 'numeric',
   hour: 'numeric',
   minute: 'numeric',
   second: 'numeric',
});

/**
 * What Polish clocks show at the moment, as if it were UTC. Only with such a
 * time can days be added and counted: every one of them has 24 hours.
 */
export function clockTimeOf(date: Date): number {
   const { year, month, day, hour, minute, second } = Object.fromEntries(
      POLISH_CLOCK.formatToParts(date).map(({ type, value }) => [
         type,
         Number(value),
      ]),
   );

   return Date.UTC(
      year,
      month - 1,
      day,
      hour,
      minute,
      second,
      date.getUTCMilliseconds(),
   );
}

/**
 * When Polish clocks show the time. The first of the two moments when they go
 * back; a time they skip becomes the one an hour later.
 */
export function momentOf(clockTime: number): Date {
   const withOffsetAt = (nearby: number) =>
      new Date(clockTime - (clockTimeOf(new Date(nearby)) - nearby));
   // The clocks change at most once within these two days.
   const before = withOffsetAt(clockTime - DAY_MS);
   const after = withOffsetAt(clockTime + DAY_MS);
   const isShown = (moment: Date) => clockTimeOf(moment) === clockTime;

   return isShown(after) && !isShown(before) ? after : before;
}

/** Midnight that a clock time's day starts with. */
export const dayStartOf = (clockTime: number): number =>
   Math.floor(clockTime / DAY_MS) * DAY_MS;

const dayOf = (clockTime: number): string =>
   new Date(clockTime).toISOString().slice(0, 10);

/** The Polish day of the moment, YYYY-MM-DD. */
export const shopDayOf = (date: Date): string => dayOf(clockTimeOf(date));

/** The Polish hour of the moment, 0–23. */
export const shopHourOf = (date: Date): number =>
   new Date(clockTimeOf(date)).getUTCHours();

/** The Polish midnight that a day starts with. 0 days ago = the day of `at`. */
export const shopDayStart = (at: Date, daysAgo = 0): Date =>
   momentOf(dayStartOf(clockTimeOf(at)) - daysAgo * DAY_MS);

/** Every Polish day from the one of `first` to the one of `last`. */
export function shopDaysBetween(first: Date, last: Date): Array<string> {
   const start = dayStartOf(clockTimeOf(first));
   const days = (dayStartOf(clockTimeOf(last)) - start) / DAY_MS + 1;

   return Array.from({ length: days }, (_, i) => dayOf(start + i * DAY_MS));
}
