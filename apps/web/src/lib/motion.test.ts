import { durationOf, easeOut, motionTo, valuesAt } from './motion';

describe('durationOf()', () => {
   it.each([
      [0, 0, 0],
      [37, 38, 210.5],
      [0, 5, 600],
      [5, 0, 600],
      [100, 50, 400],
      [0, -2, 600],
      [-2, 0, 600],
   ])('takes a time that fits the change: %i to %i', (from, to, duration) => {
      expect(durationOf(from, to)).toBeCloseTo(duration, 1);
   });
});

describe('easeOut()', () => {
   it('starts fast and slows down, from 0 to 1', () => {
      const way = [0, 0.1, 0.25, 0.5, 0.75, 1].map((time) => easeOut(time));

      // What Chromium gives for cubic-bezier(0.23, 1, 0.32, 1).
      [0, 0.398, 0.775, 0.966, 0.997, 1].forEach((expected, i) =>
         expect(way[i]).toBeCloseTo(expected, 2),
      );
   });
});

describe('valuesAt()', () => {
   const motion = motionTo(
      { orders: 38.6 },
      new Map([['orders', 7]]),
      { isWhole: true },
   );

   it('starts at the old value and ends at exactly the new one', () => {
      expect(valuesAt(motion, 0)).toEqual({ orders: 7 });
      // A frame can be a little earlier or later.
      expect(valuesAt(motion, -0.1)).toEqual({ orders: 7 });
      expect(valuesAt(motion, 1)).toEqual({ orders: 38.6 });
      expect(valuesAt(motion, 1.2)).toEqual({ orders: 38.6 });
   });

   it('shows only whole numbers in between', () => {
      const { orders } = valuesAt(motion, 0.2);

      expect(Number.isInteger(orders)).toBe(true);
      expect(orders).toBeGreaterThan(7);
      expect(orders).toBeLessThan(38);
   });

   it('keeps parts of a chart’s height', () => {
      const { a } = valuesAt(motionTo({ a: 1 }, new Map([['a', 0]])), 0.1);

      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(1);
   });
});

describe('motionTo()', () => {
   it('moves a chart as one, as long as its largest change', () => {
      const shown = new Map([
         ['mon', 0.5],
         ['tue', 1],
         ['wed', 0.8],
      ]);

      expect(motionTo({ mon: 0.25, tue: 1, wed: 1 }, shown)).toMatchObject({
         from: { mon: 0.5, tue: 1, wed: 0.8 },
         duration: durationOf(0.5, 0.25),
      });
   });

   it('doesn’t move without a change', () => {
      expect(motionTo({ mon: 0.5 }, new Map([['mon', 0.5]])).duration).toBe(0);
   });

   it('grows a new day from the given start', () => {
      expect(
         motionTo({ mon: 1, tue: 0.5 }, new Map([['mon', 1]]), {
            startOf: () => 0,
         }),
      ).toMatchObject({ from: { mon: 1, tue: 0 }, duration: 600 });
   });

   it('shows everything at once when nothing is on screen', () => {
      expect(
         motionTo({ mon: 1 }, new Map(), { startOf: () => 0 }),
      ).toMatchObject({ from: { mon: 1 }, duration: 0 });
   });
});
