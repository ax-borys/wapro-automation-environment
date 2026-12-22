import { describe, expect, it } from 'vitest';
import { isDuration, toDuration, toSeconds } from './to-seconds';

const INVALID = ['', '1', 'd', '1w', '-1d', '1.5h', ' 1d', '1D', '1dd'];

describe('toSeconds()', () => {
   it.each([
      ['1s', 1],
      ['1m', 60],
      ['1h', 60 * 60],
      ['1d', 24 * 60 * 60],
      ['3d', 3 * 24 * 60 * 60],
      ['90m', 90 * 60],
      ['0d', 0],
   ] as const)('converts %s into %i seconds', (duration, seconds) => {
      expect(toSeconds(duration)).toBe(seconds);
   });

   it.each(INVALID)("rejects '%s', also past the type check", (value) => {
      // @ts-expect-error: the type stops this at compile time.
      expect(() => toSeconds(value)).toThrow(RangeError);
   });
});

describe('isDuration()', () => {
   it('accepts what toSeconds() converts', () => {
      expect(['1s', '15m', '1h', '3d', '0d'].every(isDuration)).toBe(true);
   });

   it.each(INVALID)("rejects '%s'", (value) => {
      expect(isDuration(value)).toBe(false);
   });
});

describe('toDuration()', () => {
   it.each(['0s', '90s', '15m', '25h', '3d'] as const)(
      'gives %s back',
      (duration) => {
         expect(toDuration(toSeconds(duration))).toBe(duration);
      },
   );

   it('uses the largest whole unit', () => {
      expect(toDuration(toSeconds('48h'))).toBe('2d');
   });
});
