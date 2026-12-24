import {
   clockTimeOf,
   momentOf,
   shopDaysBetween,
   shopDayStart,
} from './shop-time';

const clock = (time: string) => Date.parse(`${time}Z`);

describe('momentOf()', () => {
   it.each([
      ['in winter', '2026-12-23T14:20:00.123', '2026-12-23T13:20:00.123Z'],
      ['in summer', '2026-07-01T14:20', '2026-07-01T12:20:00.000Z'],
      ['before clocks go forward', '2026-03-29T01:59', '2026-03-29T00:59:00.000Z'],
      ['that they skip', '2026-03-29T02:30', '2026-03-29T01:30:00.000Z'],
      ['after that', '2026-03-29T03:00', '2026-03-29T01:00:00.000Z'],
      ['before clocks go back', '2026-10-25T01:59', '2026-10-24T23:59:00.000Z'],
      ['that they show twice', '2026-10-25T02:30', '2026-10-25T00:30:00.000Z'],
      ['after that', '2026-10-25T03:00', '2026-10-25T02:00:00.000Z'],
   ])('finds a time %s', (_, shown, moment) => {
      expect(momentOf(clock(shown)).toISOString()).toBe(moment);
   });
});

it('keeps milliseconds, also of a moment before 1970', () => {
   expect(clockTimeOf(new Date('1969-12-31T12:00:00.250Z'))).toBe(
      clock('1969-12-31T13:00:00.250'),
   );
});

it('counts back days that are longer or shorter than 24 hours', () => {
   const at = new Date('2026-10-26T12:00:00Z');

   expect(shopDayStart(at).toISOString()).toBe('2026-10-25T23:00:00.000Z');
   expect(shopDayStart(at, 1).toISOString()).toBe('2026-10-24T22:00:00.000Z');
   expect(
      shopDayStart(new Date('2026-03-30T12:00:00Z'), 1).toISOString(),
   ).toBe('2026-03-28T23:00:00.000Z');
});

it('lists the days between two moments, both included', () => {
   expect(
      shopDaysBetween(
         new Date('2026-10-23T22:00:00Z'),
         new Date('2026-10-25T23:00:00Z'),
      ),
   ).toEqual(['2026-10-24', '2026-10-25', '2026-10-26']);
   expect(shopDaysBetween(new Date(0), new Date(0))).toEqual(['1970-01-01']);
});
