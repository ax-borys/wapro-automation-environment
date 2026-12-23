import { sql } from 'drizzle-orm';
import { check, int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { id, time, timestamps } from './columns';
import { ordersTable } from './orders';
import { positionsTable } from './positions';

/** Who added a tracking number, or marked it invalid. */
export const TRACKING_SOURCES = ['CHANNEL', 'STAFF'] as const;

/** A parcel. Never deleted: valid while one of its numbers isn't marked. */
export const shipmentsTable = sqliteTable(
   'shipments',
   {
      id: id(),
      orderId: text('order_id')
         .notNull()
         .references(() => ordersTable.id),
      /** The channel's id for it. null = added by staff. */
      externalId: text('external_id'),
      ...timestamps(),
   },
   (t) => [
      unique('shipments_order_id_external_id').on(t.orderId, t.externalId),
   ],
);

/**
 * How many items of a position a shipment holds: what staff say, or else the
 * channel. Only itemsOf() and sentQuantity() of @wae/kernel read the counts.
 */
export const shipmentPositionsTable = sqliteTable(
   'shipment_positions',
   {
      id: id(),
      shipmentId: text('shipment_id')
         .notNull()
         .references(() => shipmentsTable.id),
      positionId: text('position_id')
         .notNull()
         .references(() => positionsTable.id),
      /** null = it holds the position, but the channel gives no count. */
      channelQuantity: int('channel_quantity'),
      /** Set when staff changed it. The channel never overwrites it. */
      staffQuantity: int('staff_quantity'),
   },
   (t) => [
      unique('shipment_positions_shipment_id_position_id').on(
         t.shipmentId,
         t.positionId,
      ),
      check(
         'shipment_positions_quantities',
         sql`${t.channelQuantity} >= 0 AND ${t.staffQuantity} >= 0`,
      ),
   ],
);

/** Never deleted, only marked invalid. */
export const trackingNumbersTable = sqliteTable(
   'tracking_numbers',
   {
      id: id(),
      shipmentId: text('shipment_id')
         .notNull()
         .references(() => shipmentsTable.id),
      number: text().notNull(),
      carrier: text().notNull(),
      source: text({ enum: TRACKING_SOURCES }).notNull(),
      /**
       * Whether the channel had it last time. One it added itself is marked
       * when it disappears; one staff added waits to be sent while it's false.
       */
      onChannel: int('on_channel', { mode: 'boolean' }).notNull(),
      markedAt: time('marked_at'),
      /** The channel marks only its own numbers; a staff mark stays. */
      markedBy: text('marked_by', { enum: TRACKING_SOURCES }),
      ...timestamps(),
   },
   (t) => [
      unique('tracking_numbers_shipment_id_number').on(t.shipmentId, t.number),
      check(
         'tracking_numbers_marked',
         sql`(${t.markedAt} IS NULL) = (${t.markedBy} IS NULL)`,
      ),
      check(
         'tracking_numbers_channel_marks_own',
         sql`${t.markedBy} IS NOT 'CHANNEL' OR ${t.source} = 'CHANNEL'`,
      ),
   ],
);
