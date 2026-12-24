import { notSyncedSince } from './late-sync';

const NOW = new Date('2026-12-01T12:00:00Z');
const minutesAgo = (minutes: number) =>
   new Date(NOW.getTime() - minutes * 60_000);

const channel = {
   lastSyncedAt: minutesAgo(10),
   connectedAt: minutesAgo(1000),
   disabledAt: null,
};

it.each([
   ['synced a moment ago', {}, null],
   ['synced long ago', { lastSyncedAt: minutesAgo(31) }, minutesAgo(31)],
   [
      'never synced, connected long ago',
      { lastSyncedAt: null, connectedAt: minutesAgo(31) },
      minutesAgo(31),
   ],
   [
      'never synced, just connected',
      { lastSyncedAt: null, connectedAt: minutesAgo(1) },
      null,
   ],
   [
      'synced long ago, just connected again',
      { lastSyncedAt: minutesAgo(240), connectedAt: minutesAgo(1) },
      null,
   ],
   [
      'synced long ago, connected again a while ago',
      { lastSyncedAt: minutesAgo(240), connectedAt: minutesAgo(31) },
      minutesAgo(240),
   ],
   [
      'disconnected',
      { lastSyncedAt: minutesAgo(31), disabledAt: minutesAgo(20) },
      null,
   ],
])('notSyncedSince(): %s', (_, overrides, expected) => {
   expect(notSyncedSince({ ...channel, ...overrides }, NOW)).toEqual(expected);
});
