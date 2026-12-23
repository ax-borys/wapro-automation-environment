import { isDuration, toDuration, toSeconds } from '@wae/lib';
import * as v from 'valibot';

/** A window that never ends. Any other is a number of seconds. */
export const NO_END = -1;

/** When a window that started at `start` is over. null = never. */
export const windowEnd = (start: Date, window: number): Date | null =>
   window === NO_END ? null : new Date(start.getTime() + window * 1000);

/** Whether an end date is reached. One that is null never is. */
export const isOver = (end: Date | null, now: Date = new Date()): boolean =>
   end !== null && end <= now;

/** What staff write: '30m', '12h' or '3d', 0 = at once, -1 = never. */
export const windowInputSchema = v.pipe(
   v.string(),
   v.trim(),
   v.transform((value) => (value === '0' ? '0d' : value)),
   v.check(
      (value) => value === String(NO_END) || isDuration(value),
      'Write a duration like 30m, 12h or 3d, 0 for at once or -1 for never.',
   ),
   v.transform((value) => (isDuration(value) ? toSeconds(value) : NO_END)),
);

/** A window as staff write it: 86400 → '1d'. */
export const formatWindow = (window: number): string =>
   window > 0 ? toDuration(window) : String(window);
