PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_orders` (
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
	`buyer_cancellation` text,
	`source_cancelled_at` integer,
	`seller_cancellation` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_orders_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `fk_orders_buyer_id_contacts_id_fk` FOREIGN KEY (`buyer_id`) REFERENCES `contacts`(`id`),
	CONSTRAINT `orders_channel_id_external_id` UNIQUE(`channel_id`,`external_id`),
	CONSTRAINT "orders_recorded_at" CHECK(("status" IN ('RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED')) = ("recorded_at" IS NOT NULL)),
	CONSTRAINT "orders_cancelled_at" CHECK(("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL)),
	CONSTRAINT "orders_cancelled_by" CHECK(("status" = 'CANCELLED') = ("cancelled_by" IS NOT NULL)),
	CONSTRAINT "orders_source_cancelled_at" CHECK(("buyer_cancellation" IS NULL) = ("source_cancelled_at" IS NULL))
);
--> statement-breakpoint
INSERT INTO `__new_orders`(`id`, `channel_id`, `external_id`, `status`, `required_document_type`, `document_type_set_by_staff`, `payment_type`, `buyer_id`, `buyer_external_id`, `total`, `buyer_note`, `seller_note`, `placed_at`, `source_updated_at`, `recorded_at`, `cancelled_at`, `cancelled_by`, `buyer_cancellation`, `source_cancelled_at`, `seller_cancellation`, `created_at`, `updated_at`) SELECT `id`, `channel_id`, `external_id`, `status`, `required_document_type`, `document_type_set_by_staff`, `payment_type`, `buyer_id`, `buyer_external_id`, `total`, `buyer_note`, `seller_note`, `placed_at`, `source_updated_at`, `recorded_at`, `cancelled_at`, `cancelled_by`, CASE WHEN `source_cancelled_at` IS NOT NULL THEN 'COUNTED' END, `source_cancelled_at`, CASE WHEN EXISTS (SELECT 1 FROM `fulfillments` WHERE `fulfillments`.`order_id` = `orders`.`id` AND `fulfillments`.`channel_status` = 'CANCELLED') THEN 'COUNTED' END, `created_at`, `updated_at` FROM `orders`;--> statement-breakpoint
DROP TABLE `orders`;--> statement-breakpoint
ALTER TABLE `__new_orders` RENAME TO `orders`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `orders_status` ON `orders` (`status`);--> statement-breakpoint
CREATE INDEX `orders_placed_at` ON `orders` (`placed_at`);