import { newId } from './new-id';

describe('newId()', () => {
   it('makes a UUIDv7 of the current time', () => {
      const before = Date.now();
      const id = newId();
      const time = Number.parseInt(id.replaceAll('-', '').slice(0, 12), 16);

      expect(id).toMatch(
         /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/,
      );
      expect(time).toBeGreaterThanOrEqual(before);
   });

   it('sorts ids in the order they were made, without repeats', () => {
      const ids = Array.from({ length: 10_000 }, () => newId());

      expect(ids.slice().sort()).toEqual(ids);
      expect(new Set(ids).size).toBe(ids.length);
   });
});
