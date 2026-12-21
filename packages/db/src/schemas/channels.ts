import { sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';

export const CHANNEL_TYPES = ['ALLEGRO', 'SHOP'] as const;

/** One row per connected account or shop. */
export const channelsTable = sqliteTable(
   'channels',
   {
      id: id(),
      /** Picks the adapter. */
      type: text({ enum: CHANNEL_TYPES }).notNull(),
      /** The account on that channel. */
      externalId: text('external_id').notNull(),
      name: text().notNull(),
      /** Only the adapter understands it. null = never synced. */
      syncCursor: text('sync_cursor'),
      lastSyncedAt: time('last_synced_at'),
      /** Set instead of deleting: orders still point to the channel. */
      disabledAt: time('disabled_at'),
      ...timestamps(),
   },
   (t) => [unique('channels_type_external_id').on(t.type, t.externalId)],
);
