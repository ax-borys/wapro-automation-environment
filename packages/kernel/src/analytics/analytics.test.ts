import { ORDER_STATUSES } from '@wae/contract';
import {
   availableStock,
   daysOfStock,
   isLowStock,
   isSale,
} from '../index';
import type * as Kernel from '../index';

const range = (from: string, to: string) => ({
   from: new Date(from),
   to: new Date(to),
});

afterEach(() => {
   vi.unstubAllEnvs();
});

// The last column is the hour the process shows at 13:20 UTC in December: it
// proves that the time zone really changed.
describe.each([
   ['Europe/Warsaw', 14],
   ['UTC', 13],
   ['America/New_York', 8],
])('with the process in %s', (timeZone, processHour) => {
   let kernel: typeof Kernel;

   beforeEach(async () => {
      vi.stubEnv('TZ', timeZone);
      expect(new Date('2026-12-23T13:20:00Z').getHours()).toBe(processHour);
      // Loaded again: a module could keep the time zone it started with.
      vi.resetModules();
      kernel = await import('../index');
   });

   describe('periodsAt()', () => {
      it('gives each period until now, and the same part of the one before', () => {
         const at = '2026-12-23T13:20:00Z';

         expect(kernel.periodsAt(new Date(at))).toEqual({
            today: {
               current: range('2026-12-22T23:00:00Z', at),
               before: range('2026-12-15T23:00:00Z', '2026-12-16T13:20:00Z'),
            },
            week: {
               current: range('2026-12-16T23:00:00Z', at),
               before: range('2026-12-09T23:00:00Z', '2026-12-16T13:20:00Z'),
            },
            month: {
               current: range('2026-11-30T23:00:00Z', at),
               before: range('2026-10-31T23:00:00Z', '2026-11-23T13:20:00Z'),
            },
         });
      });

      it('compares the same clock time after summer time ended', () => {
         expect(
            kernel.periodsAt(new Date('2026-10-28T11:00:00Z')).today.before,
         ).toEqual(range('2026-10-20T22:00:00Z', '2026-10-21T10:00:00Z'));
      });

      it('moves a clock time that was skipped an hour later', () => {
         // 2:30 on Sunday; a week before, the clocks went from 2:00 to 3:00.
         expect(
            kernel.periodsAt(new Date('2026-04-05T00:30:00Z')).today.before,
         ).toEqual(range('2026-03-28T23:00:00Z', '2026-03-29T01:30:00Z'));
      });

      it.each([
         [
            'all of a month without that day',
            '2026-10-31T11:00:00Z',
            range('2026-08-31T22:00:00Z', '2026-09-30T22:00:00Z'),
         ],
         [
            'all of February on 30 March',
            '2027-03-30T10:00:00Z',
            range('2027-01-31T23:00:00Z', '2027-02-28T23:00:00Z'),
         ],
         [
            'part of a day on the first',
            '2026-12-01T08:00:00Z',
            range('2026-10-31T23:00:00Z', '2026-11-01T08:00:00Z'),
         ],
         [
            'December in January',
            '2027-01-15T11:00:00Z',
            range('2026-11-30T23:00:00Z', '2026-12-15T11:00:00Z'),
         ],
      ])('compares a month with %s', (_, at, before) => {
         expect(kernel.periodsAt(new Date(at)).month.before).toEqual(before);
      });
   });

   it.each([
      ['just after midnight', '2026-12-22T23:30:00Z', '2026-12-23', 0],
      ['at 2 in summer time', '2026-10-25T00:30:00Z', '2026-10-25', 2],
      ['at 2 again in winter time', '2026-10-25T01:30:00Z', '2026-10-25', 2],
   ])('gives the Polish day and hour %s', (_, moment, day, hour) => {
      expect(kernel.shopDayOf(new Date(moment))).toBe(day);
      expect(kernel.shopHourOf(new Date(moment))).toBe(hour);
   });
});

describe('isSale()', () => {
   it('is false only for a cancelled order', () => {
      expect(ORDER_STATUSES.filter((status) => !isSale({ status }))).toEqual([
         'CANCELLED',
      ]);
   });
});

const linked = (stock: number, reserved = 0, quantity = 1) => ({
   stock,
   reserved,
   quantity,
});

describe('availableStock()', () => {
   it.each([
      ['what is not reserved', [linked(10, 3)], 7],
      ['only whole units of the offer', [linked(10, 3, 3)], 2],
      ['what the scarcest product allows', [linked(7), linked(4, 0, 2)], 2],
      ['0 when more is reserved than there is', [linked(3, 5)], 0],
      ['0 for a negative stock', [linked(-4)], 0],
      ['null without products', [], null],
   ])('gives %s', (_, items, available) => {
      expect(availableStock(items)).toBe(available);
   });
});

describe('daysOfStock()', () => {
   it.each([
      ['whole days at the pace of the sales', 38, 60, 19],
      ['0 without stock', 0, 60, 0],
      ['null without sales', 38, 0, null],
      ['null when the stock is not known', null, 60, null],
   ])('gives %s', (_, stock, unitsSold, days) => {
      expect(daysOfStock(stock, unitsSold, 30)).toBe(days);
   });
});

describe('isLowStock()', () => {
   it.each([
      ['no stock and no sales', 0, null, true],
      ['4 days left', 8, 4, true],
      ['5 days left', 10, 5, false],
      ['stock that nobody buys', 3, null, false],
      ['a stock that is not known', null, null, false],
   ])('with %s', (_, stock, daysLeft, isLow) => {
      expect(isLowStock({ stock, daysLeft })).toBe(isLow);
   });
});
