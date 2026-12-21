import { sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, timestamps } from './columns';

/** Orders that couldn't be imported. A row is deleted once its import works. */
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
      ...timestamps(),
   },
   (t) => [
      unique('import_failures_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
   ],
);
