import { sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';
import { ordersTable } from './orders';

/**
 * Channel orders to fetch again. How a row got here doesn't matter: the save
 * rules, staff or any other function add and remove them.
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
      /** When tracking ends. null = no end. */
      until: time('until'),
      ...timestamps(),
   },
   (t) => [
      unique('tracked_orders_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
   ],
);
