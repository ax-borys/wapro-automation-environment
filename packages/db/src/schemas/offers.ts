import {
   int,
   primaryKey,
   sqliteTable,
   text,
   unique,
} from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id } from './columns';
import { productsTable } from './products';

export const offersTable = sqliteTable(
   'offers',
   {
      id: id(),
      channelId: text('channel_id')
         .notNull()
         .references(() => channelsTable.id),
      externalId: text('external_id').notNull(),
      title: text().notNull(),
      /** null = the channel gave none. */
      imgSrc: text('image_source'),
      approved: int({ mode: 'boolean' }).notNull().default(false),
   },
   (t) => [
      unique('offers_channel_id_external_id').on(t.channelId, t.externalId),
   ],
);

/** The products an offer is made of. */
export const itemsTable = sqliteTable(
   'items',
   {
      offerId: text('offer_id')
         .notNull()
         .references(() => offersTable.id),
      productId: text('product_id')
         .notNull()
         .references(() => productsTable.id),
      quantity: int().notNull(),
   },
   (t) => [primaryKey({ columns: [t.offerId, t.productId] })],
);
