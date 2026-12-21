import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { createdAt, id } from './columns';
import { ordersTable } from './orders';

/** Unique: an order gets one document of a kind, covering all its positions. */
const orderId = () =>
   text('order_id')
      .notNull()
      .unique()
      .references(() => ordersTable.id);

export const receiptsTable = sqliteTable('receipts', {
   id: id(),
   orderId: orderId(),
   number: text().notNull().unique(),
   fiscalNumber: text('fiscal_number').notNull().unique(),
   createdAt: createdAt(),
});

export const invoicesTable = sqliteTable('invoices', {
   id: id(),
   orderId: orderId(),
   number: text().notNull().unique(),
   createdAt: createdAt(),
});
