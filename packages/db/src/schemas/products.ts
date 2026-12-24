import { int, real, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time } from './columns';

/** Products from the ERP, not from a sales channel. */
export const productsTable = sqliteTable(
   'products',
   {
      id: id(),
      externalId: text('external_id').notNull(),
      src: text('source').notNull(),
      name: text().notNull(),
      imgSrc: text('image_source'),
      tax: int().$type<0 | 8 | 23>().notNull(),
      stock: real().notNull().default(0),
      /** When it was last compared with the ERP. null = not yet. */
      syncedAt: time('synced_at'),
   },
   (t) => [unique('products_source_external_id').on(t.src, t.externalId)],
);
