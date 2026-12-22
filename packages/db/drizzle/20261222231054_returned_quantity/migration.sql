PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_positions` (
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
	`charged_quantity` integer,
	`refunded_quantity` integer DEFAULT 0 NOT NULL,
	`returned_quantity` integer DEFAULT 0 NOT NULL,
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
	CONSTRAINT "positions_charged_quantity" CHECK("charged_quantity" BETWEEN 0 AND "quantity"),
	CONSTRAINT "positions_refunded_quantity" CHECK("refunded_quantity" BETWEEN 0 AND "quantity"),
	CONSTRAINT "positions_returned_quantity" CHECK("returned_quantity" BETWEEN 0 AND "quantity")
);
--> statement-breakpoint
INSERT INTO `__new_positions`(`id`, `order_id`, `kind`, `offer_id`, `delivery_method_id`, `external_id`, `title`, `image_source`, `quantity`, `unit_price`, `removed_quantity`, `restored_quantity`, `source_quantity`, `charged_quantity`, `refunded_quantity`, `created_at`, `updated_at`) SELECT `id`, `order_id`, `kind`, `offer_id`, `delivery_method_id`, `external_id`, `title`, `image_source`, `quantity`, `unit_price`, `removed_quantity`, `restored_quantity`, `source_quantity`, `charged_quantity`, `refunded_quantity`, `created_at`, `updated_at` FROM `positions`;--> statement-breakpoint
DROP TABLE `positions`;--> statement-breakpoint
ALTER TABLE `__new_positions` RENAME TO `positions`;--> statement-breakpoint
-- Each return was a row; now a position only says how many items came back.
UPDATE `positions` SET `returned_quantity` = (SELECT min(sum(r.`quantity`), `positions`.`quantity`) FROM `returns` r WHERE r.`position_id` = `positions`.`id`)
WHERE `id` IN (SELECT `position_id` FROM `returns`);--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
DROP TABLE `returns`;