import * as v from 'valibot';
import { formatWindow, isOver, windowEnd, windowInputSchema } from './windows';

const START = new Date('2026-12-01T00:00:00Z');

describe('windowEnd() and isOver()', () => {
   it.each([
      ['0 is over at once', 0, true],
      ['a minute is not over yet', 60, false],
      ['-1 is never over', -1, false],
   ])('%s', (_, window, over) => {
      expect(isOver(windowEnd(START, window), START)).toBe(over);
   });

   it('is over once the time has passed, unless it never ends', () => {
      const muchLater = new Date('2036-12-01T00:00:00Z');

      expect(isOver(windowEnd(START, 60), muchLater)).toBe(true);
      expect(isOver(windowEnd(START, -1), muchLater)).toBe(false);
   });
});

describe('windowInputSchema and formatWindow()', () => {
   it.each([
      ['3d', 259_200, '3d'],
      [' 12h ', 43_200, '12h'],
      ['0', 0, '0'],
      ['0d', 0, '0'],
      ['-1', -1, '-1'],
   ])('reads "%s", and writes it back', (text, window, written) => {
      expect(v.parse(windowInputSchema, text)).toBe(window);
      expect(formatWindow(window)).toBe(written);
   });

   it.each(['', '3', 'soon', '-2', '-1d', '1.5h'])('refuses "%s"', (text) => {
      expect(v.is(windowInputSchema, text)).toBe(false);
   });
});
