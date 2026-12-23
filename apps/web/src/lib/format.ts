import { formatGrosze } from '@wae/lib';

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
   const minutes = Math.floor((now.getTime() - since.getTime()) / 60_000);
   const hours = Math.floor(minutes / 60);

   if (hours >= 24) {
      return plural(Math.floor(hours / 24), 'day');
   }

   return hours ? `${hours} h` : `${minutes} min`;
}
