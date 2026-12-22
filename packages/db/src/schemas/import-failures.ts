import { sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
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
      /** Staff accept WAE's copy. Reset when a pull meets the order again. */
      dismissedAt: time('dismissed_at'),
      ...timestamps(),
   },
   (t) => [
      unique('import_failures_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
   ],
);
