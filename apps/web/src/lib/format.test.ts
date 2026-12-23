import { formatAge, formatDuration, formatZloty, plural } from './format';

describe('plural()', () => {
   it('picks the word by the count', () => {
      expect(plural(1, 'order')).toBe('1 order');
      expect(plural(0, 'order')).toBe('0 orders');
      expect(plural(2, 'day of stock', 'days of stock')).toBe('2 days of stock');
   });
});

describe('formatZloty()', () => {
   it('rounds to whole złoty', () => {
      expect(formatZloty(123_456)).toBe('1 235 zł');
      expect(formatZloty(0)).toBe('0 zł');
   });
});

describe('formatDuration()', () => {
   it('shows hours only when there are any', () => {
      expect(formatDuration(45)).toBe('45 min');
      expect(formatDuration(190)).toBe('3 h 10 min');
   });
});

describe('formatAge()', () => {
   const now = new Date(2026, 11, 23, 14, 20);
   const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

   it('uses the largest unit that fits', () => {
      expect(formatAge(ago(59), now)).toBe('59 min');
      expect(formatAge(ago(60), now)).toBe('1 h');
      expect(formatAge(ago(24 * 60 - 1), now)).toBe('23 h');
      expect(formatAge(ago(24 * 60), now)).toBe('1 day');
      expect(formatAge(ago(50 * 60), now)).toBe('2 days');
   });
});
