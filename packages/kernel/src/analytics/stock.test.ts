import { daysOfStock, isStockOld } from './stock';

it('counts days exactly, whatever the pace', () => {
   // Each lasts exactly n days: dividing by the pace could give n - 1.
   for (let days = 1; days <= 200; days += 1) {
      for (const sold of [1, 7, 11, 49, 90]) {
         expect(daysOfStock(sold * days, sold * 30, 30)).toBe(days);
      }
   }
});

it.each([
   ['exactly an hour ago', new Date('2026-12-23T12:20:00Z'), false],
   ['a second more', new Date('2026-12-23T12:19:59Z'), true],
   ['never', null, true],
])('knows whether stock that was copied %s is old', (_, syncedAt, isOld) => {
   expect(isStockOld(syncedAt, new Date('2026-12-23T13:20:00Z'))).toBe(isOld);
});
