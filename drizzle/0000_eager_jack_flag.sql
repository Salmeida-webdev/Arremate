CREATE TABLE `app_meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text,
	`actor` text NOT NULL,
	`action` text NOT NULL,
	`before_value` text DEFAULT '' NOT NULL,
	`after_value` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_order_time_idx` ON `audit_logs` (`order_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `customers` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text NOT NULL,
	`state` text NOT NULL,
	`phone` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `fulfillments` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`unit_id` text NOT NULL,
	`method` text NOT NULL,
	`status` text NOT NULL,
	`pickup_code` text NOT NULL,
	`tracking_code` text NOT NULL,
	`window_text` text NOT NULL,
	`delivered_by` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `inventory` (
	`id` text PRIMARY KEY NOT NULL,
	`unit_id` text NOT NULL,
	`product_id` text NOT NULL,
	`available` integer NOT NULL,
	`reserved` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inventory_unit_product_unique` ON `inventory` (`unit_id`,`product_id`);--> statement-breakpoint
CREATE TABLE `order_items` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`product_id` text NOT NULL,
	`fulfillment_id` text,
	`quantity` integer NOT NULL,
	`picked_quantity` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`discrepancy` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`public_code` text NOT NULL,
	`customer_id` text NOT NULL,
	`status` text NOT NULL,
	`method` text NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`total_cents` integer NOT NULL,
	`promised_at` text NOT NULL,
	`delivery_address` text NOT NULL,
	`delivery_window` text NOT NULL,
	`source` text DEFAULT 'Loja online' NOT NULL,
	`assigned_unit_id` text,
	`note` text DEFAULT '' NOT NULL,
	`preparation_started_at` text,
	`prepared_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `orders_public_code_unique` ON `orders` (`public_code`);--> statement-breakpoint
CREATE INDEX `orders_status_created_idx` ON `orders` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `products` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`sku` text NOT NULL,
	`image` text NOT NULL,
	`price_cents` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `returns` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`customer_id` text NOT NULL,
	`reason` text NOT NULL,
	`status` text NOT NULL,
	`condition` text NOT NULL,
	`destination_unit_id` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `units` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`city` text NOT NULL,
	`state` text NOT NULL,
	`address` text NOT NULL,
	`capacity` integer NOT NULL,
	`active_orders` integer DEFAULT 0 NOT NULL,
	`preparation_hours` integer DEFAULT 2 NOT NULL,
	`opening_hours` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL
);
