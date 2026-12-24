import type { Channel } from '@wae/contract';
import { AT } from '@/entities/overview/fixture';
import { stockNoteOf, syncNoteOf } from './notes';

const minutesAgo = (minutes: number) => new Date(AT.getTime() - minutes * 60_000);

const channel = (overrides: Partial<Channel> = {}): Channel => ({
   id: 'main',
   type: 'ALLEGRO',
   externalId: 'main',
   name: 'main',
   syncCursor: null,
   lastSyncedAt: minutesAgo(4),
   connectedAt: minutesAgo(9999),
   cancellationWindow: 0,
   retryWindow: 0,
   shippingWindow: 0,
   disabledAt: null,
   createdAt: minutesAgo(9999),
   updatedAt: minutesAgo(9999),
   ...overrides,
});

const disabled = channel({ disabledAt: AT, lastSyncedAt: minutesAgo(500) });

describe('syncNoteOf()', () => {
   it.each([
      ['there are no channels', [], { type: 'not-connected' }],
      [
         'all are disabled',
         [disabled, disabled],
         { type: 'not-connected' },
      ],
      [
         'one is late, which its check says',
         [channel(), channel({ lastSyncedAt: minutesAgo(31) })],
         { type: 'nothing' },
      ],
      [
         'none was synced yet',
         [channel({ lastSyncedAt: null, connectedAt: minutesAgo(1) })],
         { type: 'nothing' },
      ],
      [
         'all are synced, one of them earlier',
         [channel(), channel({ lastSyncedAt: minutesAgo(9) }), disabled],
         { type: 'synced', at: minutesAgo(9) },
      ],
   ])('when %s', (_, channels, note) => {
      expect(syncNoteOf(channels, AT)).toEqual(note);
   });
});

describe('stockNoteOf()', () => {
   it.each([
      ['fresh', minutesAgo(60), null],
      ['old', new Date('2026-12-23T08:15:00Z'), 'Stock from 09:15'],
      [
         'from another day',
         new Date('2026-12-22T08:15:00Z'),
         'Stock from 22 Dec, 09:15',
      ],
      ['never copied', null, 'Stock never copied'],
   ])('when the stock is %s', (_, stockSyncedAt, note) => {
      expect(stockNoteOf({ stockSyncedAt, calculatedAt: AT }, AT)).toBe(note);
   });
});
