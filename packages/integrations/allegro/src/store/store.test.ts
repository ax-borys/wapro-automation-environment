import { describe, expect, it } from 'vitest';
import { createPersistentStore, store } from './store';
import { memoryStorage } from '@wae/test';
import { makeUser, TEST_CONFIG } from '../testing';

const state = () => store.getState();

describe('store: users', () => {
   it('starts with no users', () => {
      expect(state().getUserNamesList()).toEqual([]);
      expect(state().getUserByName('anyone')).toBeUndefined();
   });

   it('adds several users and returns each by name', () => {
      state().setUser(makeUser('alice', { accessToken: 'a' }));
      state().setUser(makeUser('bob', { accessToken: 'b' }));

      expect(state().getUserNamesList().sort()).toEqual(['alice', 'bob']);
      expect(state().getUserByName('alice')?.accessToken).toBe('a');
      expect(state().getUserByName('bob')?.accessToken).toBe('b');
   });

   it('replaces a user when set again under the same name', () => {
      state().setUser(makeUser('alice', { accessToken: 'old' }));
      state().setUser(makeUser('alice', { accessToken: 'new' }));

      expect(state().getUserNamesList()).toEqual(['alice']);
      expect(state().getUserByName('alice')?.accessToken).toBe('new');
   });

   it('keeps client credentials and user agent from config', () => {
      expect(state().clientId).toBe(TEST_CONFIG.clientId);
      expect(state().clientSecret).toBe(TEST_CONFIG.clientSecret);
      expect(state().userAgent).toBe(TEST_CONFIG.userAgent);
   });
});

const seedAliceAndBob = () => {
   state().setUser(
      makeUser('alice', { deviceCode: { value: 'dc-a', used: false } }),
   );
   state().setUser(
      makeUser('bob', { deviceCode: { value: 'dc-b', used: false } }),
   );
};

describe('store: per-user setters change only the targeted user', () => {
   it('setAccessToken', () => {
      seedAliceAndBob();
      state().setAccessToken('alice', 'access-a');

      expect(state().getUserByName('alice')?.accessToken).toBe('access-a');
      expect(state().getUserByName('bob')?.accessToken).toBeNull();
   });

   it('setRefreshToken', () => {
      seedAliceAndBob();
      state().setRefreshToken('bob', 'refresh-b');

      expect(state().getUserByName('bob')?.refreshToken).toBe('refresh-b');
      expect(state().getUserByName('alice')?.refreshToken).toBeNull();
   });

   it('setDeviceCode, including clearing it with null', () => {
      seedAliceAndBob();
      state().setDeviceCode('alice', { value: 'dc-a2', used: false });
      state().setDeviceCode('bob', null);

      expect(state().getUserByName('alice')?.deviceCode).toEqual({
         value: 'dc-a2',
         used: false,
      });
      expect(state().getUserByName('bob')?.deviceCode).toBeNull();
   });

   it('markDeviceCodeAsUsed', () => {
      seedAliceAndBob();
      state().markDeviceCodeAsUsed('alice');

      expect(state().getUserByName('alice')?.deviceCode?.used).toBe(true);
      expect(state().getUserByName('bob')?.deviceCode?.used).toBe(false);
   });

   it('markDeviceCodeAsUsed is a no-op when the user has no device code', () => {
      state().setUser(makeUser('alice'));

      expect(() => state().markDeviceCodeAsUsed('alice')).not.toThrow();
      expect(state().getUserByName('alice')?.deviceCode).toBeNull();
   });

   it('clearTokens', () => {
      state().setUser(
         makeUser('alice', { accessToken: 'a', refreshToken: 'r' }),
      );
      state().setUser(
         makeUser('bob', { accessToken: 'b', refreshToken: 'rb' }),
      );

      state().clearTokens('alice');

      expect(state().getUserByName('alice')).toMatchObject({
         accessToken: null,
         refreshToken: null,
      });
      expect(state().getUserByName('bob')).toMatchObject({
         accessToken: 'b',
         refreshToken: 'rb',
      });
   });

   it('setCursor', () => {
      seedAliceAndBob();
      state().setCursor('alice', 'processingOrders', {
         lastSyncUpdatedAt: '2026-12-01T00:00:00.000Z',
      });

      expect(
         state().getUserByName('alice')?.cursors.processingOrders
            .lastSyncUpdatedAt,
      ).toBe('2026-12-01T00:00:00.000Z');
      expect(
         state().getUserByName('alice')?.cursors.readyForProcessingOrders
            .lastSyncUpdatedAt,
      ).toBe(TEST_CONFIG.initialCursorUpdatedAtIsoDate);
      expect(
         state().getUserByName('bob')?.cursors.processingOrders
            .lastSyncUpdatedAt,
      ).toBe(TEST_CONFIG.initialCursorUpdatedAtIsoDate);
   });

   // Once a user is authenticated the device code is no longer needed, so it can be null.
   // The cursor must still be saved, otherwise orders get pulled again on every sync.
   it('setCursor saves the cursor for a user without a device code', () => {
      state().setUser(
         makeUser('alice', { deviceCode: null, refreshToken: 'r' }),
      );
      state().setCursor('alice', 'processingOrders', {
         lastSyncUpdatedAt: '2026-12-01T00:00:00.000Z',
      });

      expect(
         state().getUserByName('alice')?.cursors.processingOrders
            .lastSyncUpdatedAt,
      ).toBe('2026-12-01T00:00:00.000Z');
   });
});

describe('store: unknown user', () => {
   const cursor = { lastSyncUpdatedAt: '2026-12-01T00:00:00.000Z' };

   it.each([
      ['setAccessToken', () => state().setAccessToken('ghost', 't')],
      ['setRefreshToken', () => state().setRefreshToken('ghost', 't')],
      [
         'setDeviceCode',
         () => state().setDeviceCode('ghost', { value: 'd', used: false }),
      ],
      ['markDeviceCodeAsUsed', () => state().markDeviceCodeAsUsed('ghost')],
      ['clearTokens', () => state().clearTokens('ghost')],
      [
         'setCursor',
         () => state().setCursor('ghost', 'processingOrders', cursor),
      ],
   ])('%s is a no-op and does not create the user', (_, action) => {
      state().setUser(makeUser('alice'));

      expect(action).not.toThrow();
      expect(state().getUserNamesList()).toEqual(['alice']);
   });
});

describe('store: persistence', () => {
   const KEY = 'allegro-persist-test';

   it('persists only users, not client credentials', () => {
      const storage = memoryStorage();
      const appStore = createPersistentStore({
         name: KEY,
         storage,
         config: TEST_CONFIG,
      });

      appStore.getState().setUser(makeUser('alice', { refreshToken: 'r-a' }));

      const persisted = JSON.parse(storage.data.get(KEY)!);

      expect(persisted.version).toBe(2);
      expect(Object.keys(persisted.state)).toEqual(['_users']);
      expect(persisted.state._users.alice.refreshToken).toBe('r-a');
      expect(storage.data.get(KEY)).not.toContain(TEST_CONFIG.clientSecret);
   });

   it('restores every user from storage', () => {
      const storage = memoryStorage();
      const first = createPersistentStore({
         name: KEY,
         storage,
         config: TEST_CONFIG,
      });

      first.getState().setUser(makeUser('alice', { refreshToken: 'r-a' }));
      first.getState().setUser(makeUser('bob', { refreshToken: 'r-b' }));

      const second = createPersistentStore({
         name: KEY,
         storage,
         config: TEST_CONFIG,
      });

      expect(second.getState().getUserNamesList().sort()).toEqual([
         'alice',
         'bob',
      ]);
      expect(second.getState().getUserByName('bob')?.refreshToken).toBe('r-b');
   });

   // Before multi-account support (version 1) the store held one set of tokens at the top level.
   // There is no `migrate` function, so that data is dropped rather than turned into a user.
   it('drops single-user (version 1) data instead of crashing', () => {
      const storage = memoryStorage();
      storage.setItem(
         KEY,
         JSON.stringify({
            version: 1,
            state: {
               accessToken: 'legacy-access',
               refreshToken: 'legacy-refresh',
               deviceId: 'legacy-device',
               cursors: {
                  readyForProcessingOrders: {
                     lastSyncUpdatedAt: '2026-11-01T00:00:00.000Z',
                  },
                  processingOrders: {
                     lastSyncUpdatedAt: '2026-11-01T00:00:00.000Z',
                  },
               },
            },
         }),
      );

      const appStore = createPersistentStore({
         name: KEY,
         storage,
         config: TEST_CONFIG,
      });

      expect(appStore.getState().getUserNamesList()).toEqual([]);
   });
});
