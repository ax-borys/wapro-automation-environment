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
	CONSTRAINT "positions_refunded_quantity" CHECK("refunded_quantity" BETWEEN 0 AND "quantity")
);
--> statement-breakpoint
INSERT INTO `__new_positions`(`id`, `order_id`, `kind`, `offer_id`, `delivery_method_id`, `external_id`, `title`, `image_source`, `quantity`, `unit_price`, `removed_quantity`, `restored_quantity`, `source_quantity`, `refunded_quantity`, `created_at`, `updated_at`) SELECT `id`, `order_id`, `kind`, `offer_id`, `delivery_method_id`, `external_id`, `title`, `image_source`, `quantity`, `unit_price`, `removed_quantity`, `restored_quantity`, `source_quantity`, `refunded_quantity`, `created_at`, `updated_at` FROM `positions`;--> statement-breakpoint
DROP TABLE `positions`;--> statement-breakpoint
ALTER TABLE `__new_positions` RENAME TO `positions`;--> statement-breakpoint
-- Recorded orders: what wasn't removed, if that adds up to the total. Else a
-- refund removed items since, so refunded positions get those back.
UPDATE `positions` SET `charged_quantity` = CASE
	WHEN (SELECT sum((p.`quantity` - p.`removed_quantity`) * p.`unit_price`) FROM `positions` p WHERE p.`order_id` = `positions`.`order_id`)
		<> (SELECT o.`total` FROM `orders` o WHERE o.`id` = `positions`.`order_id`)
		AND EXISTS (SELECT 1 FROM `refunds` r WHERE r.`position_id` = `positions`.`id`)
	THEN `quantity`
	ELSE `quantity` - `removed_quantity`
END
WHERE `order_id` IN (SELECT `id` FROM `orders` WHERE `status` IN ('RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED'));--> statement-breakpoint
PRAGMA foreign_keys=ON;