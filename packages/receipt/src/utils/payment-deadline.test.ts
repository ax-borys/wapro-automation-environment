import { expect, it } from 'vitest';
import { paymentDeadline } from './payment-deadline';

const date = (month: number, day: number) => new Date(2026, month - 1, day);

it.each([
   ['POSTPAID', date(12, 22), date(12, 29)],
   // The first day of a cycle, a day within it, and its last day.
   ['PREPAID', date(12, 16), date(12, 30)],
   ['PREPAID', date(12, 22), date(12, 30)],
   ['PREPAID', date(12, 29), date(12, 30)],
   // Before the first cycle.
   ['PREPAID', date(8, 11), date(8, 12)],
] as const)('%s on %s is due on %s', (paymentType, now, expected) => {
   expect(paymentDeadline(paymentType, now)).toEqual(expected);
});
