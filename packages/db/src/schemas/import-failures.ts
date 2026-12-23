import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';

/**
 * Orders that couldn't be imported or updated. A row is deleted once the order
 * no longer fails. A saved order with a failure that isn't dismissed can't be
 * recorded.
 */
export const importFailuresTable = sqliteTable(
   'import_failures',
   {
      id: id(),
      channelId: text('channel_id')
         .notNull()
         .references(() => channelsTable.id),
      /** The order that failed. */
      externalId: text('external_id').notNull(),
      reason: text().notNull(),
      /**
       * The order is invalid, or WAE's copy is good enough. Reset when the
       * order changes on the channel.
       */
      dismissedAt: time('dismissed_at'),
      /** Staff's choice for this failure. null = the channel's retry window. */
      dismissWindow: int('dismiss_window'),
      ...timestamps(),
   },
   (t) => [
      unique('import_failures_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
      check('import_failures_dismiss_window', sql`${t.dismissWindow} >= -1`),
   ],
);
