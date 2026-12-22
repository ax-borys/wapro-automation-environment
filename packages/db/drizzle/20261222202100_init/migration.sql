CREATE TABLE `channels` (
	`id` text PRIMARY KEY,
	`type` text NOT NULL,
	`external_id` text NOT NULL,
	`name` text NOT NULL,
	`sync_cursor` text,
	`last_synced_at` integer,
	`disabled_at` integer,
	`cancellation_window` integer DEFAULT 86400 NOT NULL,
	`retry_window` integer DEFAULT 259200 NOT NULL,
	`shipping_window` integer DEFAULT 259200 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `channels_type_external_id` UNIQUE(`type`,`external_id`),
	CONSTRAINT "channels_windows" CHECK("cancellation_window" >= 0 AND "retry_window" >= 0 AND "shipping_window" >= 0)
);
--> statement-breakpoint
CREATE TABLE `addresses` (
	`id` text PRIMARY KEY,
	`street` text NOT NULL,
	`postal_code` text NOT NULL,
	`city` text NOT NULL,
	`country_code` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` text PRIMARY KEY,
	`first_name` text,
	`last_name` text,
	`company_name` text,
	`email` text,
	`phone_number` text,
	`address_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_contacts_address_id_addresses_id_fk` FOREIGN KEY (`address_id`) REFERENCES `addresses`(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL UNIQUE,
	`number` text NOT NULL UNIQUE,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_invoices_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
);
--> statement-breakpoint
CREATE TABLE `receipts` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL UNIQUE,
	`number` text NOT NULL UNIQUE,
	`fiscal_number` text NOT NULL UNIQUE,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_receipts_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
);
--> statement-breakpoint
CREATE TABLE `delivery_methods` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`name` text NOT NULL,
	`product_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_delivery_methods_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `fk_delivery_methods_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`),
	CONSTRAINT `delivery_methods_channel_id_external_id` UNIQUE(`channel_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `fulfillments` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL UNIQUE,
	`status` text NOT NULL,
	`channel_status` text,
	`recipient_id` text NOT NULL,
	`delivery_method_id` text NOT NULL,
	`pickup_point_id` text,
	`packages` integer DEFAULT 1 NOT NULL,
	`shipped_at` integer,
	`delivered_at` integer,
	`returned_at` integer,
	`cancelled_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_fulfillments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_fulfillments_recipient_id_contacts_id_fk` FOREIGN KEY (`recipient_id`) REFERENCES `contacts`(`id`),
	CONSTRAINT `fk_fulfillments_delivery_method_id_delivery_methods_id_fk` FOREIGN KEY (`delivery_method_id`) REFERENCES `delivery_methods`(`id`),
	CONSTRAINT `fk_fulfillments_pickup_point_id_pickup_points_id_fk` FOREIGN KEY (`pickup_point_id`) REFERENCES `pickup_points`(`id`)
);
--> statement-breakpoint
CREATE TABLE `pickup_points` (
	`id` text PRIMARY KEY,
	`external_id` text,
	`name` text,
	`description` text,
	`address_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_pickup_points_address_id_addresses_id_fk` FOREIGN KEY (`address_id`) REFERENCES `addresses`(`id`)
);
--> statement-breakpoint
CREATE TABLE `import_failures` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`reason` text NOT NULL,
	`dismissed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_import_failures_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `import_failures_channel_id_external_id` UNIQUE(`channel_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`offer_id` text NOT NULL,
	`product_id` text NOT NULL,
	`quantity` integer NOT NULL,
	CONSTRAINT `items_pk` PRIMARY KEY(`offer_id`, `product_id`),
	CONSTRAINT `fk_items_offer_id_offers_id_fk` FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`),
	CONSTRAINT `fk_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`)
);
--> statement-breakpoint
CREATE TABLE `offers` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`title` text NOT NULL,
	`image_source` text,
	`approved` integer DEFAULT false NOT NULL,
	CONSTRAINT `fk_offers_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `offers_channel_id_external_id` UNIQUE(`channel_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`required_document_type` text NOT NULL,
	`document_type_set_by_staff` integer DEFAULT false NOT NULL,
	`payment_type` text NOT NULL,
	`buyer_id` text NOT NULL,
	`buyer_external_id` text,
	`total` integer NOT NULL,
	`buyer_note` text,
	`seller_note` text,
	`placed_at` integer NOT NULL,
	`source_updated_at` integer NOT NULL,
	`recorded_at` integer,
	`cancelled_at` integer,
	`cancelled_by` text,
	`source_cancelled_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_orders_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `fk_orders_buyer_id_contacts_id_fk` FOREIGN KEY (`buyer_id`) REFERENCES `contacts`(`id`),
	CONSTRAINT `orders_channel_id_external_id` UNIQUE(`channel_id`,`external_id`),
	CONSTRAINT "orders_recorded_at" CHECK(("status" IN ('RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED')) = ("recorded_at" IS NOT NULL)),
	CONSTRAINT "orders_cancelled_at" CHECK(("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL)),
	CONSTRAINT "orders_cancelled_by" CHECK(("status" = 'CANCELLED') = ("cancelled_by" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`external_id` text,
	`status` text NOT NULL,
	`amount` integer NOT NULL,
	`paid_at` integer,
	`cancelled_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_payments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `payments_order_id_external_id` UNIQUE(`order_id`,`external_id`),
	CONSTRAINT "payments_amount" CHECK("amount" >= 0)
);
--> statement-breakpoint
CREATE TABLE `positions` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`kind` text NOT NULL,
	`offer_id` text,
	`delivery_method_id` text,
	`external_id` text,
	`title` text NOT NULL,
	`image_source` text,
	`quantity` integer NOT NULL,
	`unit_price` integer NOT NULL,
	`removed_quantity` integer DEFAULT 0 NOT NULL,
	`restored_quantity` integer DEFAULT 0 NOT NULL,
	`source_quantity` integer,
	`refunded_quantity` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_positions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_positions_offer_id_offers_id_fk` FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`),
	CONSTRAINT `fk_positions_delivery_method_id_delivery_methods_id_fk` FOREIGN KEY (`delivery_method_id`) REFERENCES `delivery_methods`(`id`),
	CONSTRAINT `positions_order_id_external_id` UNIQUE(`order_id`,`external_id`),
	CONSTRAINT "positions_kind" CHECK(("kind" = 'PRODUCT' AND "offer_id" IS NOT NULL AND "delivery_method_id" IS NULL) OR ("kind" = 'DELIVERY' AND "delivery_method_id" IS NOT NULL AND "offer_id" IS NULL AND "quantity" = 1)),
	CONSTRAINT "positions_quantity" CHECK("quantity" >= 1),
	CONSTRAINT "positions_unit_price" CHECK("unit_price" >= 0),
	CONSTRAINT "positions_removed_quantity" CHECK("removed_quantity" BETWEEN 0 AND "quantity"),
	CONSTRAINT "positions_restored_quantity" CHECK("restored_quantity" BETWEEN 0 AND "quantity" - "removed_quantity"),
	CONSTRAINT "positions_refunded_quantity" CHECK("refunded_quantity" BETWEEN 0 AND "quantity")
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY,
	`external_id` text NOT NULL,
	`source` text NOT NULL,
	`name` text NOT NULL,
	`image_source` text,
	`tax` integer NOT NULL,
	`stock` real DEFAULT 0 NOT NULL,
	CONSTRAINT `products_source_external_id` UNIQUE(`source`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `refunds` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`position_id` text,
	`amount` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_refunds_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_refunds_position_id_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`),
	CONSTRAINT "refunds_amount" CHECK("amount" > 0)
);
--> statement-breakpoint
CREATE TABLE `returns` (
	`id` text PRIMARY KEY,
	`position_id` text NOT NULL,
	`quantity` integer NOT NULL,
	`refund_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_returns_position_id_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`),
	CONSTRAINT `fk_returns_refund_id_refunds_id_fk` FOREIGN KEY (`refund_id`) REFERENCES `refunds`(`id`),
	CONSTRAINT "returns_quantity" CHECK("quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE `shipment_positions` (
	`id` text PRIMARY KEY,
	`shipment_id` text NOT NULL,
	`position_id` text NOT NULL,
	CONSTRAINT `fk_shipment_positions_shipment_id_shipments_id_fk` FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`),
	CONSTRAINT `fk_shipment_positions_position_id_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`),
	CONSTRAINT `shipment_positions_shipment_id_position_id` UNIQUE(`shipment_id`,`position_id`)
);
--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`external_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_shipments_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `shipments_order_id_external_id` UNIQUE(`order_id`,`external_id`)
);
--> statement-breakpoint
CREATE TABLE `tracking_numbers` (
	`id` text PRIMARY KEY,
	`shipment_id` text NOT NULL,
	`number` text NOT NULL,
	`carrier` text NOT NULL,
	`source` text NOT NULL,
	`on_channel` integer NOT NULL,
	`marked_at` integer,
	`marked_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_tracking_numbers_shipment_id_shipments_id_fk` FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`),
	CONSTRAINT `tracking_numbers_shipment_id_number` UNIQUE(`shipment_id`,`number`),
	CONSTRAINT "tracking_numbers_marked" CHECK(("marked_at" IS NULL) = ("marked_by" IS NULL)),
	CONSTRAINT "tracking_numbers_channel_marks_own" CHECK("marked_by" IS NOT 'CHANNEL' OR "source" = 'CHANNEL')
);
--> statement-breakpoint
CREATE TABLE `tracked_orders` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`order_id` text,
	`source_updated_at` integer NOT NULL,
	`until` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_tracked_orders_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `fk_tracked_orders_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `tracked_orders_channel_id_external_id` UNIQUE(`channel_id`,`external_id`)
);
--> statement-breakpoint
CREATE INDEX `orders_status` ON `orders` (`status`);