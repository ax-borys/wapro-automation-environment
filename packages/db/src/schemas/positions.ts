import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, timestamps } from './columns';
import { deliveryMethodsTable } from './fulfillments';
import { offersTable } from './offers';
import { ordersTable } from './orders';

/** An item that was bought, or a delivery charge. */
export const POSITION_KINDS = ['PRODUCT', 'DELIVERY'] as const;

export const positionsTable = sqliteTable(
   'positions',
   {
      id: id(),
      orderId: text('order_id')
         .notNull()
         .references(() => ordersTable.id),
      kind: text({ enum: POSITION_KINDS }).notNull(),
      /** Only for PRODUCT: the offer that was bought. */
      offerId: text('offer_id').references(() => offersTable.id),
      /** Only for DELIVERY: its product comes from the delivery method. */
      deliveryMethodId: text('delivery_method_id').references(
         () => deliveryMethodsTable.id,
      ),
      /** This row's id on the channel, not the offer's. null = none. */
      externalId: text('external_id'),
      title: text().notNull(),
      imgSrc: text('image_source'),
      quantity: int().notNull(),
      /** For one piece, in grosze. */
      unitPrice: int('unit_price').notNull(),
      /** Removed by the channel or a refund; counts if not handed over. */
      removedQuantity: int('removed_quantity').notNull().default(0),
      /** Removed by the channel, but staff restored them before recording. */
      restoredQuantity: int('restored_quantity').notNull().default(0),
      /** What the channel had left the last time. null = it doesn't say. */
      sourceQuantity: int('source_quantity'),
      /** What the buyer was charged for. Set once, by recording the order. */
      chargedQuantity: int('charged_quantity'),
      /** Refunded items the buyer had been sent; the others are removed. */
      refundedQuantity: int('refunded_quantity').notNull().default(0),
      /** Items that came back, refunded or not. */
      returnedQuantity: int('returned_quantity').notNull().default(0),
      ...timestamps(),
   },
   (t) => [
      unique('positions_order_id_external_id').on(t.orderId, t.externalId),
      check(
         'positions_kind',
         sql`(${t.kind} = 'PRODUCT' AND ${t.offerId} IS NOT NULL AND ${t.deliveryMethodId} IS NULL) OR (${t.kind} = 'DELIVERY' AND ${t.deliveryMethodId} IS NOT NULL AND ${t.offerId} IS NULL AND ${t.quantity} = 1)`,
      ),
      check('positions_quantity', sql`${t.quantity} >= 1`),
      check('positions_unit_price', sql`${t.unitPrice} >= 0`),
      check(
         'positions_removed_quantity',
         sql`${t.removedQuantity} BETWEEN 0 AND ${t.quantity}`,
      ),
      check(
         'positions_restored_quantity',
         sql`${t.restoredQuantity} BETWEEN 0 AND ${t.quantity} - ${t.removedQuantity}`,
      ),
      check(
         'positions_charged_quantity',
         sql`${t.chargedQuantity} BETWEEN 0 AND ${t.quantity}`,
      ),
      check(
         'positions_refunded_quantity',
         sql`${t.refundedQuantity} BETWEEN 0 AND ${t.quantity}`,
      ),
      check(
         'positions_returned_quantity',
         sql`${t.returnedQuantity} BETWEEN 0 AND ${t.quantity}`,
      ),
   ],
);
