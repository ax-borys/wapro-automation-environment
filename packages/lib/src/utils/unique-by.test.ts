import { uniqueBy } from './unique-by';

describe('uniqueBy()', () => {
   it('keeps the last value of a key, in the place of the first', () => {
      const values = [
         { id: 'a', n: 1 },
         { id: 'b', n: 2 },
         { id: 'a', n: 3 },
      ];

      expect(uniqueBy(values, (value) => value.id)).toEqual([
         { id: 'a', n: 3 },
         { id: 'b', n: 2 },
      ]);
   });

   it('returns no values for no values', () => {
      expect(uniqueBy([], (value) => value)).toEqual([]);
   });
});
