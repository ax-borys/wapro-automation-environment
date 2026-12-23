import { mockOverview } from '@/entities/overview/mock';
import { averageOf, figuresOf } from './figures';

const valuesOf = (...args: Parameters<typeof figuresOf>) =>
   Object.fromEntries(figuresOf(...args).map(({ id, value }) => [id, value]));

describe('figuresOf()', () => {
   it('follows the period, except for what is about now', () => {
      const today = valuesOf(mockOverview, 'today');
      const month = valuesOf(mockOverview, 'month');

      expect(today.orders).toBe('37');
      expect(month.orders).not.toBe(today.orders);
      expect(month.refunded).not.toBe(today.refunded);
      expect(month.recording).toBe(today.recording);
      expect(month['on-the-way']).toBe(today['on-the-way']);
   });

   it('compares recording with the same weekday a week ago', () => {
      const recording = figuresOf(mockOverview, 'today').find(
         ({ id }) => id === 'recording',
      );

      expect(recording?.context).toEqual({
         now: 118,
         before: 164,
         isLessBetter: true,
      });
   });
});

it('has no average without orders', () => {
   expect(averageOf({ orders: 0, revenue: 0 })).toBe(0);
   expect(averageOf({ orders: 4, revenue: 10_000 })).toBe(2500);
});
