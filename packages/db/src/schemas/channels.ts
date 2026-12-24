import { toSeconds } from '@wae/lib';
import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';

export const CHANNEL_TYPES = ['ALLEGRO', 'SHOP'] as const;

/**
 * One row per connected account or shop. Windows are in seconds: 0 = over at
 * once, -1 = never over. Only windowEnd() of @wae/kernel reads them.
 */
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
      /** When its account was last connected. */
      connectedAt: time('connected_at')
         .notNull()
         .$defaultFn(() => new Date()),
      /** Set instead of deleting: orders still point to the channel. */
      disabledAt: time('disabled_at'),
      /** How long the channel can take back its own cancellation. */
      cancellationWindow: int('cancellation_window')
         .notNull()
         .default(toSeconds('1d')),
      /** When an order that never got into WAE is dismissed. */
      retryWindow: int('retry_window').notNull().default(toSeconds('3d')),
      /** How long an order is tracked once all of it is shipped. */
      shippingWindow: int('shipping_window')
         .notNull()
         .default(toSeconds('3d')),
      ...timestamps(),
   },
   (t) => [
      unique('channels_type_external_id').on(t.type, t.externalId),
      check(
         'channels_windows',
         sql`${t.cancellationWindow} >= -1 AND ${t.retryWindow} >= -1 AND ${t.shippingWindow} >= -1`,
      ),
   ],
);
