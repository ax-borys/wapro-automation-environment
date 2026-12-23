import { int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';
import { addressesTable, contactsTable } from './contacts';
import { ordersTable } from './orders';
import { productsTable } from './products';

/**
 * Statuses before anything is handed over, set by staff or the channel.
 * SUSPENDED = on hold: the order can't be recorded until it changes.
 */
export const CHANNEL_FULFILLMENT_STATUSES = [
   'PENDING',
   'PREPARING',
   'READY',
   'SUSPENDED',
] as const;

/** What a channel can show of an order's shipping. CANCELLED = by the seller. */
export const LAST_SEEN_STATUSES = [
   ...CHANNEL_FULFILLMENT_STATUSES,
   'CANCELLED',
] as const;

/**
 * Where the items are. Calculated from shipments, returns and removals once
 * something is handed over; see docs/architecture/orders.md.
 */
export const FULFILLMENT_STATUSES = [
   ...CHANNEL_FULFILLMENT_STATUSES,
   'PARTIALLY_SHIPPED',
   'SHIPPED',
   'PARTIALLY_RETURNED',
   'RETURNED',
   'DELIVERED',
   'CANCELLED',
] as const;

export const deliveryMethodsTable = sqliteTable(
   'delivery_methods',
   {
      id: id(),
      channelId: text('channel_id')
         .notNull()
         .references(() => channelsTable.id),
      externalId: text('external_id').notNull(),
      name: text().notNull(),
      /** The delivery product put on the receipt. null = not mapped yet. */
      productId: text('product_id').references(() => productsTable.id),
      ...timestamps(),
   },
   (t) => [
      unique('delivery_methods_channel_id_external_id').on(
         t.channelId,
         t.externalId,
      ),
   ],
);

/** A pickup point as given for one order. Never shared, like contacts. */
export const pickupPointsTable = sqliteTable('pickup_points', {
   id: id(),
   externalId: text('external_id'),
   name: text(),
   description: text(),
   addressId: text('address_id')
      .notNull()
      .references(() => addressesTable.id),
   ...timestamps(),
});

export const fulfillmentsTable = sqliteTable('fulfillments', {
   id: id(),
   /** Unique: one per order. */
   orderId: text('order_id')
      .notNull()
      .unique()
      .references(() => ordersTable.id),
   status: text({ enum: FULFILLMENT_STATUSES }).notNull(),
   /**
    * The status last seen on the channel. null = not seen yet. CANCELLED only
    * once it took effect, or when we sent it.
    */
   channelStatus: text('channel_status', { enum: LAST_SEEN_STATUSES }),
   /** When staff last changed something the channel wasn't told yet. */
   pushNeededAt: time('push_needed_at'),
   recipientId: text('recipient_id')
      .notNull()
      .references(() => contactsTable.id),
   deliveryMethodId: text('delivery_method_id')
      .notNull()
      .references(() => deliveryMethodsTable.id),
   /** null = delivered to the recipient's address. */
   pickupPointId: text('pickup_point_id').references(
      () => pickupPointsTable.id,
   ),
   packages: int().notNull().default(1),
   /** When the first valid shipment appeared. */
   shippedAt: time('shipped_at'),
   /** Set by staff when the buyer got the items without a parcel. */
   deliveredAt: time('delivered_at'),
   returnedAt: time('returned_at'),
   cancelledAt: time('cancelled_at'),
   ...timestamps(),
});
