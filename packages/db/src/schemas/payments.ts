import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';
import { ordersTable } from './orders';

export const PAYMENT_STATUSES = [
   'PENDING',
   'PAID',
   'PARTIALLY_REFUNDED',
   'REFUNDED',
   'CANCELLED',
] as const;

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
      /** In grosze. */
      refundedAmount: int('refunded_amount').notNull().default(0),
      paidAt: time('paid_at'),
      /** The last refund. */
      refundedAt: time('refunded_at'),
      cancelledAt: time('cancelled_at'),
      ...timestamps(),
   },
   (t) => [
      unique('payments_order_id_external_id').on(t.orderId, t.externalId),
      check(
         'payments_refunded_amount',
         sql`${t.refundedAmount} BETWEEN 0 AND ${t.amount}`,
      ),
   ],
);
