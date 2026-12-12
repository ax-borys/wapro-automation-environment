import { describe, expect, it } from 'vitest';
import { fetchCursor, saveCursor } from './cursor-actions';
import { store } from '../store/store';
import { makeUser, TEST_CONFIG, asAllegroError } from '../test/helpers';
import { AllegroError } from '../error/allegro-error';

describe('fetchCursor / saveCursor', () => {
   it('returns the initial cursor as a Date', () => {
      store.getState().setUser(makeUser('alice'));

      expect(fetchCursor('alice', 'processingOrders')).toEqual({
         lastSyncUpdatedAt: new Date(TEST_CONFIG.initialCursorUpdatedAtIsoDate),
      });
   });

   it('round-trips a saved cursor', () => {
      store
         .getState()
         .setUser(
            makeUser('alice', { deviceCode: { value: 'd', used: true } }),
         );
      const date = new Date('2026-12-05T12:34:56.789Z');

      saveCursor('alice', 'readyForProcessingOrders', {
         lastSyncUpdatedAt: date,
      });

      expect(
         fetchCursor('alice', 'readyForProcessingOrders').lastSyncUpdatedAt,
      ).toEqual(date);
   });

   it('keeps cursors separate for each user', () => {
      store
         .getState()
         .setUser(
            makeUser('alice', { deviceCode: { value: 'a', used: true } }),
         );
      store
         .getState()
         .setUser(makeUser('bob', { deviceCode: { value: 'b', used: true } }));

      saveCursor('alice', 'processingOrders', {
         lastSyncUpdatedAt: new Date('2026-12-01T00:00:00Z'),
      });
      saveCursor('bob', 'processingOrders', {
         lastSyncUpdatedAt: new Date('2026-12-09T00:00:00Z'),
      });

      expect(
         fetchCursor(
            'alice',
            'processingOrders',
         ).lastSyncUpdatedAt.toISOString(),
      ).toBe('2026-12-01T00:00:00.000Z');
      expect(
         fetchCursor('bob', 'processingOrders').lastSyncUpdatedAt.toISOString(),
      ).toBe('2026-12-09T00:00:00.000Z');
   });

   it('saves the cursor for a user without a device code', () => {
      store
         .getState()
         .setUser(makeUser('alice', { deviceCode: null, refreshToken: 'r' }));
      const date = new Date('2026-12-05T00:00:00Z');

      saveCursor('alice', 'processingOrders', { lastSyncUpdatedAt: date });

      expect(
         fetchCursor('alice', 'processingOrders').lastSyncUpdatedAt,
      ).toEqual(date);
   });

   it('fetchCursor throws INVALID_REFERENCE for an unknown user', () => {
      expect(() => fetchCursor('ghost', 'processingOrders')).toThrow(
         AllegroError,
      );

      try {
         fetchCursor('ghost', 'processingOrders');
      } catch (error) {
         expect(asAllegroError(error).code).toBe('INVALID_REFERENCE');
      }
   });
});
