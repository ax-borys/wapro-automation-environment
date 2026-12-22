import { describe, expect, it } from 'vitest';
import { chunk } from './chunk';

describe('chunk()', () => {
   it('splits items into chunks of the given size, the last one shorter', () => {
      expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
   });

   it('returns one chunk when everything fits', () => {
      expect(chunk([1, 2], 5)).toEqual([[1, 2]]);
   });

   it('returns no chunks for no items', () => {
      expect(chunk([], 3)).toEqual([]);
   });

   it.each([0, -1, 1.5, Number.NaN])('rejects a chunk size of %s', (size) => {
      expect(() => chunk([1], size)).toThrow(RangeError);
   });
});
