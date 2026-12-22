import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { id, timestamps } from './columns';
import { ordersTable } from './orders';
import { positionsTable } from './positions';

/**
 * Money given back: the only place for refunds. The caps span several rows, so
 * the services check them, not the database.
 */
export const refundsTable = sqliteTable(
   'refunds',
   {
      id: id(),
      orderId: text('order_id')
         .notNull()
         .references(() => ordersTable.id),
      /** An item or a delivery. null = compensation. */
      positionId: text('position_id').references(() => positionsTable.id),
      /** In grosze. */
      amount: int().notNull(),
      ...timestamps(),
   },
   (t) => [check('refunds_amount', sql`${t.amount} > 0`)],
);
