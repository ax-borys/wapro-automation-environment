import type { Rows } from './rows';
import { nextRows } from './rows';
import { motionTo } from './motion';

/** Where a row's number starts when it goes to 9. */
const startOf = ({ shown }: Rows, id: string) =>
   motionTo({ units: 9 }, shown.get(id) ?? new Map()).from.units;

/** The rows of the month a, b and c, each with 3 units on screen. */
function shownRows(): Rows {
   const rows = nextRows(null, { group: 'month', ids: ['a', 'b', 'c'] });

   rows.shown.forEach((shown) => shown.set('units', 3));

   return rows;
}

describe('nextRows()', () => {
   it('matches the rows of one group by id', () => {
      // One is gone, one is new, and the order changed.
      const next = nextRows(shownRows(), {
         group: 'month',
         ids: ['c', 'new', 'a'],
      });

      expect([...next.shown.keys()]).toEqual(['c', 'new', 'a']);
      expect(startOf(next, 'a')).toBe(3);
      expect(startOf(next, 'c')).toBe(3);
      expect(startOf(next, 'new')).toBe(9);
      expect([...next.fading]).toEqual(['new']);
   });

   it('starts a row anew that was gone', () => {
      const without = nextRows(shownRows(), { group: 'month', ids: ['a'] });
      const back = nextRows(without, { group: 'month', ids: ['a', 'b'] });

      expect(startOf(back, 'b')).toBe(9);
      expect([...back.fading]).toEqual(['b']);
   });

   it('shows another group at once, with its own numbers', () => {
      const next = nextRows(shownRows(), { group: 'week', ids: ['a', 'new'] });

      expect(startOf(next, 'a')).toBe(9);
      expect(startOf(next, 'new')).toBe(9);
      expect(next.fading.size).toBe(0);
   });

   it('fades every row in after loading, with its real numbers', () => {
      const next = nextRows(nextRows(null, null), {
         group: 'month',
         ids: ['a', 'b'],
      });

      expect([...next.fading]).toEqual(['a', 'b']);
      expect(startOf(next, 'a')).toBe(9);
   });

   it('shows what is known already at once', () => {
      expect(shownRows().fading.size).toBe(0);
   });
});
