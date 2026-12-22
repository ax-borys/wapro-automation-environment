import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';
import { ordersTable } from './orders';

/** Money coming in only. Money given back is in refunds. */
export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'CANCELLED'] as const;

/** An order has several when a payment is retried or paid in parts. */
export const paymentsTable = sqliteTable(
   'payments',
   {
      id: id(),
      orderId: text('order_id')
         .notNull()
         .references(() => ordersTable.id),
      /** null = the channel gives none, e.g. cash on delivery. */
      externalId: text('external_id'),
      status: text({ enum: PAYMENT_STATUSES }).notNull(),
      /** In grosze. */
      amount: int().notNull(),
      paidAt: time('paid_at'),
      cancelledAt: time('cancelled_at'),
      ...timestamps(),
   },
   (t) => [
      unique('payments_order_id_external_id').on(t.orderId, t.externalId),
      check('payments_amount', sql`${t.amount} >= 0`),
   ],
);
