import { toSeconds } from '@wae/lib';
import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';

export const CHANNEL_TYPES = ['ALLEGRO', 'SHOP'] as const;

/** One row per connected account or shop. Windows are in seconds. */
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
      /** How long the channel can take back its own cancellation. 0 = never. */
      cancellationWindow: int('cancellation_window')
         .notNull()
         .default(toSeconds('1d')),
      /** How long a failed import is fetched again. */
      retryWindow: int('retry_window').notNull().default(toSeconds('3d')),
      /** How long a shipped order is tracked, until couriers are tracked. */
      shippingWindow: int('shipping_window')
         .notNull()
         .default(toSeconds('3d')),
      ...timestamps(),
   },
   (t) => [
      unique('channels_type_external_id').on(t.type, t.externalId),
      check(
         'channels_windows',
         sql`${t.cancellationWindow} >= 0 AND ${t.retryWindow} >= 0 AND ${t.shippingWindow} >= 0`,
      ),
   ],
);
