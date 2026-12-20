import { describe, expect, it } from 'vitest';
import { createCursor } from '@wae/allegro';
import { holdCursorAtPendingOrders } from './hold-cursor';

const cursor = createCursor(new Date('2026-12-05T00:00:00.000Z'));
const preparedAt = (iso: string) => ({ preparedAt: new Date(iso) });

describe('holdCursorAtPendingOrders()', () => {
   it('keeps the cursor when nothing is pending', () => {
      expect(holdCursorAtPendingOrders(cursor, [])).toEqual(cursor);
   });

   it('moves the cursor back to the oldest pending order', () => {
      expect(
         holdCursorAtPendingOrders(cursor, [
            preparedAt('2026-12-03T00:00:00.000Z'),
            preparedAt('2026-12-02T00:00:00.000Z'),
         ]),
      ).toEqual(createCursor(new Date('2026-12-02T00:00:00.000Z')));
   });

   it('never moves the cursor forward', () => {
      expect(
         holdCursorAtPendingOrders(cursor, [
            preparedAt('2026-12-09T00:00:00.000Z'),
         ]),
      ).toEqual(cursor);
   });
});
