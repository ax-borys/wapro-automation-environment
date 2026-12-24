import { createLatest, nextMoment } from './latest';

describe('createLatest()', () => {
   it('prefers the load asked for later, whichever arrives first', () => {
      const latest = createLatest<string>();
      const [first, second] = [nextMoment(), nextMoment()];

      expect(latest.load('a', 'old', first)).toBe('old');
      expect(latest.load('a', 'new', second)).toBe('new');
      expect(latest.load('a', 'old', first)).toBe('new');
      expect(latest.changedSince(0)).toEqual([]);
   });

   it('prefers a change to every load asked for before it', () => {
      const latest = createLatest<string | null>();
      const before = nextMoment();

      latest.change('a', null);

      const after = nextMoment();

      expect(latest.load('a', 'loaded', before)).toBeNull();
      expect(latest.load('a', 'loaded', after)).toBe('loaded');
      // Still a change to whoever asked before it.
      expect(latest.changedSince(before)).toEqual(['a']);
      expect(latest.changedSince(after)).toEqual([]);
   });
});
