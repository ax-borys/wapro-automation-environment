import { sql } from 'drizzle-orm';
import {
   check,
   index,
   int,
   sqliteTable,
   text,
   unique,
} from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';
import { contactsTable } from './contacts';

/** Whether the order's receipt or invoice has been issued, and refunded. */
export const ORDER_STATUSES = [
   'PENDING',
   'RECORDED',
   'CANCELLED',
   'PARTIALLY_REFUNDED',
   'REFUNDED',
] as const;

/** Statuses of an order whose document has been issued. */
export const RECORDED_STATUSES = [
   'RECORDED',
   'PARTIALLY_REFUNDED',
   'REFUNDED',
] as const satisfies ReadonlyArray<(typeof ORDER_STATUSES)[number]>;

/** Who cancelled the order. The channel can only take back its own. */
export const CANCELLED_BY = ['STAFF', 'CHANNEL'] as const;

/**
 * What became of a cancellation the channel shows. OPEN = it couldn't cancel
 * the order, so staff have to decide. COUNTED = dealt with: it never cancels
 * the order again. OVERRULED = staff restored items to go on with the order.
 */
export const CANCELLATION_STATES = ['OPEN', 'COUNTED', 'OVERRULED'] as const;

/** When the buyer pays, not how. */
export const PAYMENT_TYPES = ['PREPAID', 'POSTPAID'] as const;

export const DOCUMENT_TYPES = ['RECEIPT', 'INVOICE'] as const;

export const ordersTable = sqliteTable(
   'orders',
   {
      id: id(),
      channelId: text('channel_id')
         .notNull()
         .references(() => channelsTable.id),
      externalId: text('external_id').notNull(),
      status: text({ enum: ORDER_STATUSES }).notNull().default('PENDING'),
      requiredDocumentType: text('required_document_type', {
         enum: DOCUMENT_TYPES,
      }).notNull(),
      /** Staff chose the document type, so imports leave it alone. */
      documentTypeSetByStaff: int('document_type_set_by_staff', {
         mode: 'boolean',
      })
         .notNull()
         .default(false),
      paymentType: text('payment_type', { enum: PAYMENT_TYPES }).notNull(),
      buyerId: text('buyer_id')
         .notNull()
         .references(() => contactsTable.id),
      /** The buyer's account on the channel. null = guest. */
      buyerExternalId: text('buyer_external_id'),
      /** What the buyer pays, delivery included, in grosze. */
      total: int().notNull(),
      buyerNote: text('buyer_note'),
      sellerNote: text('seller_note'),
      /** When the buyer ordered. */
      placedAt: time('placed_at').notNull(),
      /** When the channel last changed the order. */
      sourceUpdatedAt: time('source_updated_at').notNull(),
      recordedAt: time('recorded_at'),
      cancelledAt: time('cancelled_at'),
      cancelledBy: text('cancelled_by', { enum: CANCELLED_BY }),
      /** The buyer's cancellation, or the channel's own. null = none shown. */
      buyerCancellation: text('buyer_cancellation', {
         enum: CANCELLATION_STATES,
      }),
      /** When the buyer, or the channel itself, cancelled the order. */
      sourceCancelledAt: time('source_cancelled_at'),
      /**
       * Our own cancellation, or one made in the channel's panel. null = none
       * shown.
       */
      sellerCancellation: text('seller_cancellation', {
         enum: CANCELLATION_STATES,
      }),
      ...timestamps(),
   },
   (t) => [
      unique('orders_channel_id_external_id').on(t.channelId, t.externalId),
      index('orders_status').on(t.status),
      index('orders_placed_at').on(t.placedAt),
      check(
         'orders_recorded_at',
         sql`(${t.status} IN ('RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED')) = (${t.recordedAt} IS NOT NULL)`,
      ),
      check(
         'orders_cancelled_at',
         sql`(${t.status} = 'CANCELLED') = (${t.cancelledAt} IS NOT NULL)`,
      ),
      check(
         'orders_cancelled_by',
         sql`(${t.status} = 'CANCELLED') = (${t.cancelledBy} IS NOT NULL)`,
      ),
      check(
         'orders_source_cancelled_at',
         sql`(${t.buyerCancellation} IS NULL) = (${t.sourceCancelledAt} IS NULL)`,
      ),
   ],
);
