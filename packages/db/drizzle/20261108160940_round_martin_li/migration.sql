ALTER TABLE `products` ADD `source` text NOT NULL DEFAULT 'wapro';--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_products` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`external_id` text NOT NULL,
	`source` text NOT NULL,
	`name` text NOT NULL,
	`image_source` text,
	`tax` integer NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `source_external_id` UNIQUE(`source`,`external_id`)
);
--> statement-breakpoint
INSERT INTO `__new_products`(`id`, `external_id`, `source`, `name`, `image_source`, `tax`, `stock`) SELECT `id`, `external_id`, `source`, `name`, `image_source`, `tax`, `stock` FROM `products`;--> statement-breakpoint
DROP TABLE `products`;--> statement-breakpoint
ALTER TABLE `__new_products` RENAME TO `products`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
