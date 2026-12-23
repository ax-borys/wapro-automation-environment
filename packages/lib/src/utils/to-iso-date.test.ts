import { expect, it } from 'vitest';
import { toIsoDate } from './to-iso-date';

it.each([
   [new Date(2026, 0, 5), '2026-01-05'],
   // Around midnight, where the UTC day is another one.
   [new Date(2026, 11, 31, 0, 30), '2026-12-31'],
   [new Date(2026, 11, 31, 23, 30), '2026-12-31'],
])('toIsoDate(%s) is %s', (date, expected) => {
   expect(toIsoDate(date)).toBe(expected);
});
