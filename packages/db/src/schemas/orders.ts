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
import { offersTable } from './offers';

/** Whether the order's receipt or invoice has been issued. */
export const ORDER_STATUSES = ['PENDING', 'RECORDED', 'CANCELLED'] as const;

/** Why someone has to look at the order. */
export const ATTENTION_REASONS = [
   'CHANGED_AFTER_RECORDING',
   'CANCELLED_AFTER_RECORDING',
] as const;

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
      /** null = nothing to look at. */
      attentionReason: text('attention_reason', { enum: ATTENTION_REASONS }),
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
      /** In grosze. */
      deliveryCost: int('delivery_cost').notNull(),
      buyerNote: text('buyer_note'),
      sellerNote: text('seller_note'),
      /** When the buyer ordered. */
      placedAt: time('placed_at').notNull(),
      /** When the channel last changed the order. */
      sourceUpdatedAt: time('source_updated_at').notNull(),
      /**
       * Hash of the channel data the document depends on, as last imported.
       * Shows whether the channel changed it since then.
       */
      sourceFingerprint: text('source_fingerprint').notNull(),
      recordedAt: time('recorded_at'),
      cancelledAt: time('cancelled_at'),
      /**
       * When the channel cancelled the order. Kept when staff restore it, so the
       * next import doesn't cancel it again.
       */
      sourceCancelledAt: time('source_cancelled_at'),
      ...timestamps(),
   },
   (t) => [
      unique('orders_channel_id_external_id').on(t.channelId, t.externalId),
      index('orders_status').on(t.status),
      check(
         'orders_recorded_at',
         sql`(${t.status} = 'RECORDED') = (${t.recordedAt} IS NOT NULL)`,
      ),
      check(
         'orders_cancelled_at',
         sql`(${t.status} = 'CANCELLED') = (${t.cancelledAt} IS NOT NULL)`,
      ),
   ],
);

export const positionsTable = sqliteTable(
   'positions',
   {
      id: id(),
      orderId: text('order_id')
         .notNull()
         .references(() => ordersTable.id),
      offerId: text('offer_id')
         .notNull()
         .references(() => offersTable.id),
      /** This row's id on the channel, not the offer's. */
      externalId: text('external_id').notNull(),
      title: text().notNull(),
      imgSrc: text('image_source').notNull(),
      quantity: int().notNull(),
      /** For one piece, in grosze. */
      unitPrice: int('unit_price').notNull(),
   },
   (t) => [
      unique('positions_order_id_external_id').on(t.orderId, t.externalId),
   ],
);
