import { int, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core';
import { channelsTable } from './channels';
import { id, time, timestamps } from './columns';
import { addressesTable, contactsTable } from './contacts';
import { ordersTable } from './orders';
import { productsTable } from './products';

/** Where the parcel is. */
export const FULFILLMENT_STATUSES = [
   'PENDING',
   'PREPARING',
   'READY',
   'SHIPPED',
   'DELIVERED',
   'RETURNED',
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
   shippedAt: time('shipped_at'),
   deliveredAt: time('delivered_at'),
   returnedAt: time('returned_at'),
   cancelledAt: time('cancelled_at'),
   ...timestamps(),
});
