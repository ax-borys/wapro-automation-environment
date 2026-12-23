PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_refunds` (
	`id` text PRIMARY KEY,
	`order_id` text NOT NULL,
	`position_id` text,
	`quantity` integer,
	`amount` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_refunds_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_refunds_position_id_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`),
	CONSTRAINT "refunds_amount" CHECK("amount" > 0),
	CONSTRAINT "refunds_quantity" CHECK("quantity" > 0)
);
--> statement-breakpoint
INSERT INTO `__new_refunds`(`id`, `order_id`, `position_id`, `amount`, `created_at`, `updated_at`) SELECT `id`, `order_id`, `position_id`, `amount`, `created_at`, `updated_at` FROM `refunds`;--> statement-breakpoint
DROP TABLE `refunds`;--> statement-breakpoint
ALTER TABLE `__new_refunds` RENAME TO `refunds`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_shipment_positions` (
	`id` text PRIMARY KEY,
	`shipment_id` text NOT NULL,
	`position_id` text NOT NULL,
	`channel_quantity` integer,
	`staff_quantity` integer,
	CONSTRAINT `fk_shipment_positions_shipment_id_shipments_id_fk` FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`),
	CONSTRAINT `fk_shipment_positions_position_id_positions_id_fk` FOREIGN KEY (`position_id`) REFERENCES `positions`(`id`),
	CONSTRAINT `shipment_positions_shipment_id_position_id` UNIQUE(`shipment_id`,`position_id`),
	CONSTRAINT "shipment_positions_quantities" CHECK("channel_quantity" >= 0 AND "staff_quantity" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_shipment_positions`(`id`, `shipment_id`, `position_id`) SELECT `id`, `shipment_id`, `position_id` FROM `shipment_positions`;--> statement-breakpoint
DROP TABLE `shipment_positions`;--> statement-breakpoint
ALTER TABLE `__new_shipment_positions` RENAME TO `shipment_positions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;