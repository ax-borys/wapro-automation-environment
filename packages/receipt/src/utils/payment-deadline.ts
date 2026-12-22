import type { Order } from '@wae/contract';

const MS_PER_DAY = 86_400_000;
const CYCLE_DAYS = 14;
const CYCLE_START = Date.UTC(2026, 7, 12); // Aug 12. Check it's the date you intend.

const addDays = (date: Date, days: number) =>
   new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** A week for postpaid orders; the end of the 14-day cycle for the others. */
export function paymentDeadline(
   paymentType: Order['paymentType'],
   now: Date,
): Date {
   if (paymentType === 'POSTPAID') {
      return addDays(now, 7);
   }

   const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
   const daysSinceStart = (today - CYCLE_START) / MS_PER_DAY;
   const daysIntoCycle =
      ((daysSinceStart % CYCLE_DAYS) + CYCLE_DAYS) % CYCLE_DAYS;

   return addDays(now, CYCLE_DAYS - daysIntoCycle);
}
