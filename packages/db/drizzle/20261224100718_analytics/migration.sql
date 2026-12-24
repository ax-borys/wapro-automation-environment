ALTER TABLE `products` ADD `synced_at` integer;--> statement-breakpoint
CREATE INDEX `orders_placed_at` ON `orders` (`placed_at`);