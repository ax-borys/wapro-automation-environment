import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';
import { ordersTable } from './orders';

/**
 * Channel orders to fetch again. Tracking ends by setting `until`: the row
 * stays, because it knows the channel's latest date and what staff chose.
 */
export const trackedOrdersTable = sqliteTable(
   'tracked_orders',
   {
      id: id(),
      channelId: text('channel_id')
         .notNull()
         .references(() => channelsTable.id),
      externalId: text('external_id').notNull(),
      /** null = a failed import, not an order in WAE yet. */
      orderId: text('order_id').references(() => ordersTable.id),
      /** The channel's date, which the adapter uses to build its ranges. */
      sourceUpdatedAt: time('source_updated_at').notNull(),
      /** When tracking ends, or ended. null = no end. */
      until: time('until'),
      /**
       * Staff's choice for this order. null = the channel's shipping window,
       * 0 = don't track it at all, -1 = always track it.
       */
      window: int(),
      ...timestamps(),
   },
   (t) => [
      unique('tracked_orders_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
      check('tracked_orders_window', sql`${t.window} >= -1`),
   ],
);
