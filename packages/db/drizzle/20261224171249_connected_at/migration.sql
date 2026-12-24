PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_channels` (
	`id` text PRIMARY KEY,
	`type` text NOT NULL,
	`external_id` text NOT NULL,
	`name` text NOT NULL,
	`sync_cursor` text,
	`last_synced_at` integer,
	`connected_at` integer NOT NULL,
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
INSERT INTO `__new_channels`(`id`, `type`, `external_id`, `name`, `sync_cursor`, `last_synced_at`, `connected_at`, `disabled_at`, `cancellation_window`, `retry_window`, `shipping_window`, `created_at`, `updated_at`) SELECT `id`, `type`, `external_id`, `name`, `sync_cursor`, `last_synced_at`, `created_at`, `disabled_at`, `cancellation_window`, `retry_window`, `shipping_window`, `created_at`, `updated_at` FROM `channels`;--> statement-breakpoint
DROP TABLE `channels`;--> statement-breakpoint
ALTER TABLE `__new_channels` RENAME TO `channels`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
