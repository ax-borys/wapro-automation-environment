PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_import_failures` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`reason` text NOT NULL,
	`dismissed_at` integer,
	`dismiss_window` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_import_failures_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `import_failures_channel_id_external_id` UNIQUE(`channel_id`,`external_id`),
	CONSTRAINT "import_failures_dismiss_window" CHECK("dismiss_window" >= -1)
);
--> statement-breakpoint
INSERT INTO `__new_import_failures`(`id`, `channel_id`, `external_id`, `reason`, `dismissed_at`, `created_at`, `updated_at`) SELECT `id`, `channel_id`, `external_id`, `reason`, `dismissed_at`, `created_at`, `updated_at` FROM `import_failures`;--> statement-breakpoint
DROP TABLE `import_failures`;--> statement-breakpoint
ALTER TABLE `__new_import_failures` RENAME TO `import_failures`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tracked_orders` (
	`id` text PRIMARY KEY,
	`channel_id` text NOT NULL,
	`external_id` text NOT NULL,
	`order_id` text,
	`source_updated_at` integer NOT NULL,
	`until` integer,
	`window` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_tracked_orders_channel_id_channels_id_fk` FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`),
	CONSTRAINT `fk_tracked_orders_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `tracked_orders_channel_id_external_id` UNIQUE(`channel_id`,`external_id`),
	CONSTRAINT "tracked_orders_window" CHECK("window" >= -1)
);
--> statement-breakpoint
INSERT INTO `__new_tracked_orders`(`id`, `channel_id`, `external_id`, `order_id`, `source_updated_at`, `until`, `created_at`, `updated_at`) SELECT `id`, `channel_id`, `external_id`, `order_id`, `source_updated_at`, `until`, `created_at`, `updated_at` FROM `tracked_orders`;--> statement-breakpoint
DROP TABLE `tracked_orders`;--> statement-breakpoint
ALTER TABLE `__new_tracked_orders` RENAME TO `tracked_orders`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_channels` (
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
	CONSTRAINT "channels_windows" CHECK("cancellation_window" >= -1 AND "retry_window" >= -1 AND "shipping_window" >= -1)
);
--> statement-breakpoint
INSERT INTO `__new_channels`(`id`, `type`, `external_id`, `name`, `sync_cursor`, `last_synced_at`, `disabled_at`, `cancellation_window`, `retry_window`, `shipping_window`, `created_at`, `updated_at`) SELECT `id`, `type`, `external_id`, `name`, `sync_cursor`, `last_synced_at`, `disabled_at`, `cancellation_window`, `retry_window`, `shipping_window`, `created_at`, `updated_at` FROM `channels`;--> statement-breakpoint
DROP TABLE `channels`;--> statement-breakpoint
ALTER TABLE `__new_channels` RENAME TO `channels`;--> statement-breakpoint
PRAGMA foreign_keys=ON;