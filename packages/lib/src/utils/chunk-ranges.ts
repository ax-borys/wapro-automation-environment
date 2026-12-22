export type DateRange = { from: Date; to: Date };

/**
 * Groups dates into at most maxRanges ranges to fetch, leaving out the largest
 * gaps. Neighbours closer than minGap (ms) always share a range. Then, while
 * there are too many ranges, the two with the smallest gap between them join.
 */
export function chunkRanges(
   dates: ReadonlyArray<Date>,
   { minGap, maxRanges }: { minGap: number; maxRanges: number },
): Array<DateRange> {
   if (!Number.isInteger(maxRanges) || maxRanges < 1) {
      throw new RangeError(
         `maxRanges must be a positive integer, got ${maxRanges}.`,
      );
   }

   const sorted = dates.map((date) => date.getTime()).sort((a, b) => a - b);
   const ranges: Array<{ from: number; to: number }> = [];

   for (const time of sorted) {
      const last = ranges.at(-1);

      if (last && time - last.to < minGap) {
         last.to = time;
      } else {
         ranges.push({ from: time, to: time });
      }
   }

   while (ranges.length > maxRanges) {
      let smallest = 1;

      for (let i = 2; i < ranges.length; i++) {
         if (
            ranges[i].from - ranges[i - 1].to <
            ranges[smallest].from - ranges[smallest - 1].to
         ) {
            smallest = i;
         }
      }

      ranges[smallest - 1].to = ranges[smallest].to;
      ranges.splice(smallest, 1);
   }

   return ranges.map(({ from, to }) => ({
      from: new Date(from),
      to: new Date(to),
   }));
}
