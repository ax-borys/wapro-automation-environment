import { sharesOf } from './shares';

const methods = (...orders: Array<number>) =>
   orders.map((count, i) => ({ name: `Method ${i + 1}`, orders: count }));

const rowsOf = (...orders: Array<number>) =>
   sharesOf(methods(...orders)).map(({ name, percent }) => [name, percent]);

describe('sharesOf()', () => {
   it('puts all but the 4 most used methods together', () => {
      expect(rowsOf(40, 20, 15, 10, 9, 6)).toEqual([
         ['Method 1', 40],
         ['Method 2', 20],
         ['Method 3', 15],
         ['Method 4', 10],
         ['Other', 15],
      ]);
   });

   it('lists 4 methods without the rest', () => {
      expect(rowsOf(4, 3, 2, 1)).toEqual([
         ['Method 1', 40],
         ['Method 2', 30],
         ['Method 3', 20],
         ['Method 4', 10],
      ]);
   });

   it('is empty without orders', () => {
      expect(sharesOf([])).toEqual([]);
   });
});
