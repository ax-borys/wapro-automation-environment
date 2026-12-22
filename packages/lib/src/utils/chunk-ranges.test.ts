import { chunkRanges } from './chunk-ranges';

const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.UTC(2026, 11, 1) + hours * HOUR);
const hoursOf = (ranges: ReturnType<typeof chunkRanges>) =>
   ranges.map(({ from, to }) => [
      (from.getTime() - at(0).getTime()) / HOUR,
      (to.getTime() - at(0).getTime()) / HOUR,
   ]);

describe('chunkRanges()', () => {
   it('returns no ranges for no dates', () => {
      expect(chunkRanges([], { minGap: HOUR, maxRanges: 3 })).toEqual([]);
   });

   it('puts close neighbours into one range, in any order', () => {
      const dates = [at(5), at(0), at(0.5), at(5.2), at(20)];

      const ranges = chunkRanges(dates, { minGap: HOUR, maxRanges: 10 });

      expect(hoursOf(ranges)).toEqual([
         [0, 0.5],
         [5, 5.2],
         [20, 20],
      ]);
   });

   it('joins the closest ranges first, so the largest gaps stay out', () => {
      const dates = [at(0), at(10), at(13), at(100), at(102)];

      expect(hoursOf(chunkRanges(dates, { minGap: 1, maxRanges: 2 }))).toEqual([
         [0, 13],
         [100, 102],
      ]);
   });

   it('never returns more than maxRanges', () => {
      const dates = Array.from({ length: 50 }, (_, i) => at(i * i));

      expect(chunkRanges(dates, { minGap: 1, maxRanges: 4 })).toHaveLength(4);
   });

   it('covers every date', () => {
      const dates = Array.from({ length: 30 }, (_, i) => at((i * 37) % 101));
      const ranges = chunkRanges(dates, { minGap: HOUR, maxRanges: 5 });

      expect(
         dates.every((d) => ranges.some((r) => r.from <= d && d <= r.to)),
      ).toBe(true);
   });

   it.each([0, 1.5])('rejects maxRanges of %s', (maxRanges) => {
      expect(() => chunkRanges([at(0)], { minGap: 1, maxRanges })).toThrow(
         RangeError,
      );
   });
});
