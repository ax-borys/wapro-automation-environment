CREATE TABLE `addresses` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`postal_code` text NOT NULL,
	`street` text NOT NULL,
	`country_tag` text NOT NULL,
	`city` text NOT NULL,
	`client_tag` text
);
--> statement-breakpoint
CREATE TABLE `customers` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`addressId` integer,
	`first_name` text,
	`last_name` text,
	`company_name` text,
	`email` text,
	`phoneNumber` text,
	`external_id` text UNIQUE,
	`client_tag` text,
	CONSTRAINT `fk_customers_addressId_addresses_id_fk` FOREIGN KEY (`addressId`) REFERENCES `addresses`(`id`)
);
--> statement-breakpoint
CREATE TABLE `deliveries` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`addressId` integer NOT NULL,
	`point_id` text,
	`point_name` text,
	`point_description` text,
	`client_tag` text,
	CONSTRAINT `fk_deliveries_addressId_addresses_id_fk` FOREIGN KEY (`addressId`) REFERENCES `addresses`(`id`)
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`order_id` integer NOT NULL,
	`number` text NOT NULL UNIQUE,
	`client_tag` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_invoices_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`offer_id` integer NOT NULL,
	`product_id` integer NOT NULL,
	`quantity` integer NOT NULL,
	CONSTRAINT `items_pk` PRIMARY KEY(`offer_id`, `product_id`),
	CONSTRAINT `fk_items_offer_id_offers_id_fk` FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`),
	CONSTRAINT `fk_items_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`)
);
--> statement-breakpoint
CREATE TABLE `offers` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`external_id` text NOT NULL,
	`source` text NOT NULL,
	`title` text NOT NULL,
	`image_source` text NOT NULL,
	`approved` integer DEFAULT false NOT NULL,
	CONSTRAINT `source_external_id` UNIQUE(`external_id`,`source`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`customer_id` integer NOT NULL,
	`recepient_id` integer NOT NULL,
	`delivery_id` integer NOT NULL,
	`external_id` text NOT NULL,
	`source` text NOT NULL,
	`status` text NOT NULL,
	`total_to_pay` integer NOT NULL,
	`total_paid` integer NOT NULL,
	`payment_method` text NOT NULL,
	`packages` integer DEFAULT 1 NOT NULL,
	`requiredDocumentType` text DEFAULT 'RECEIPT' NOT NULL,
	`fulfilled_at` integer,
	`prepared_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`client_tag` text,
	CONSTRAINT `fk_orders_customer_id_customers_id_fk` FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
	CONSTRAINT `fk_orders_recepient_id_recipients_id_fk` FOREIGN KEY (`recepient_id`) REFERENCES `recipients`(`id`),
	CONSTRAINT `fk_orders_delivery_id_deliveries_id_fk` FOREIGN KEY (`delivery_id`) REFERENCES `deliveries`(`id`),
	CONSTRAINT `source_external_id` UNIQUE(`external_id`,`source`)
);
--> statement-breakpoint
CREATE TABLE `positions` (
	`receipt_id` integer,
	`invoice_id` integer,
	`order_id` integer NOT NULL,
	`offer_id` integer NOT NULL,
	`title` text NOT NULL,
	`image_source` text NOT NULL,
	`quantity` integer NOT NULL,
	`price` integer NOT NULL,
	`client_tag` text,
	CONSTRAINT `positions_pk` PRIMARY KEY(`receipt_id`, `order_id`, `offer_id`),
	CONSTRAINT `fk_positions_receipt_id_receipts_id_fk` FOREIGN KEY (`receipt_id`) REFERENCES `receipts`(`id`),
	CONSTRAINT `fk_positions_invoice_id_invoices_id_fk` FOREIGN KEY (`invoice_id`) REFERENCES `invoices`(`id`),
	CONSTRAINT `fk_positions_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`),
	CONSTRAINT `fk_positions_offer_id_offers_id_fk` FOREIGN KEY (`offer_id`) REFERENCES `offers`(`id`)
);
--> statement-breakpoint
CREATE TABLE `products` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`external_id` text NOT NULL UNIQUE,
	`name` text NOT NULL,
	`image_source` text,
	`tax` integer NOT NULL,
	`stock` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `receipts` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`order_id` integer NOT NULL,
	`number` text NOT NULL UNIQUE,
	`fiscal_number` text NOT NULL UNIQUE,
	`client_tag` text,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_receipts_order_id_orders_id_fk` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`)
);
--> statement-breakpoint
CREATE TABLE `recipients` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`addressId` integer NOT NULL,
	`first_name` text,
	`last_name` text,
	`company_name` text,
	`email` text,
	`phoneNumber` text,
	`client_tag` text,
	CONSTRAINT `fk_recipients_addressId_addresses_id_fk` FOREIGN KEY (`addressId`) REFERENCES `addresses`(`id`)
);
