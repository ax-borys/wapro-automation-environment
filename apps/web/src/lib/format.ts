import { shopDayOf, shopHourOf } from '@wae/kernel';
import { formatGrosze } from '@wae/lib';
import { format, parseISO } from 'date-fns';

/** "1 order", "3 orders" */
export const plural = (count: number, one: string, many = `${one}s`): string =>
   `${count} ${count === 1 ? one : many}`;

/** 123456 → "1 235 zł", for headlines and charts. */
export const formatZloty = (grosze: number): string =>
   formatGrosze(Math.round(grosze / 100) * 100).replace(',00', '');

/** "45 min", "3 h 10 min" */
export function formatDuration(minutes: number): string {
   const hours = Math.floor(minutes / 60);

   return hours ? `${hours} h ${minutes % 60} min` : `${minutes} min`;
}

/** How long ago it was, roughly: "12 min", "3 h" or "2 days". */
export function formatAge(since: Date, now: Date): string {
   // `now` can be a little behind something that has just happened.
   const minutes = Math.max(
      0,
      Math.floor((now.getTime() - since.getTime()) / 60_000),
   );
   const hours = Math.floor(minutes / 60);

   if (hours >= 24) {
      return plural(Math.floor(hours / 24), 'day');
   }

   return hours ? `${hours} h` : `${minutes} min`;
}

/**
 * A YYYY-MM-DD day in a date-fns pattern, e.g. "Wed, 23 Dec". It's that day in
 * every time zone: `new Date(day)` would be the one before in America.
 */
export const formatDay = (day: string, pattern: string): string =>
   format(parseISO(day), pattern);

/** What Polish clocks show at the moment: "09:15". */
function formatShopTime(at: Date): string {
   const hour = String(shopHourOf(at)).padStart(2, '0');
   // Poland is always whole hours away from UTC.
   const minute = String(at.getUTCMinutes()).padStart(2, '0');

   return `${hour}:${minute}`;
}

/** The Polish day and time of the moment: "23 Dec, 09:15". */
export const formatMoment = (at: Date): string =>
   `${formatDay(shopDayOf(at), 'd MMM')}, ${formatShopTime(at)}`;

/** Only the time when it's from the same Polish day as `now`. */
export const formatRecent = (at: Date, now: Date): string =>
   shopDayOf(at) === shopDayOf(now) ? formatShopTime(at) : formatMoment(at);
