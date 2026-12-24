import { daysOfStock } from './stock';

it('counts days exactly, whatever the pace', () => {
   // Each lasts exactly n days: dividing by the pace could give n - 1.
   for (let days = 1; days <= 200; days += 1) {
      for (const sold of [1, 7, 11, 49, 90]) {
         expect(daysOfStock(sold * days, sold * 30, 30)).toBe(days);
      }
   }
});
