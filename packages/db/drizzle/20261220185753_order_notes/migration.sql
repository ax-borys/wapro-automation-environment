ALTER TABLE `orders` ADD `buyer_note` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `seller_note` text;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_positions` (
	`receipt_id` integer,
	`invoice_id` integer,
	`order_id` integer NOT NULL,
	`offer_id` integer NOT NULL,
	`title` text NOT NULL,
	`image_source` text NOT NULL,
	`quantity` integer NOT NULL,
	`price` integer NOT NULL,
	`client_tag` text,
	CONSTRAINT `fk_positions_receipt_id_receipts_id_fk` FOREIGN KEY (`receipt_id`) REFERENCES `receipts`(`id`),
	CONSTRAINT `fk_positions_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`),
	CONSTRAINT `fk_positions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_positions_offer_id_offers_id_fk` FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`)
);
--> statement-breakpoint
INSERT INTO `__new_positions`(`receipt_id`, `invoice_id`, `order_id`, `offer_id`, `title`, `image_source`, `quantity`, `price`, `client_tag`) SELECT `receipt_id`, `invoice_id`, `order_id`, `offer_id`, `title`, `image_source`, `quantity`, `price`, `client_tag` FROM `positions`;--> statement-breakpoint
DROP TABLE `positions`;--> statement-breakpoint
ALTER TABLE `__new_positions` RENAME TO `positions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;