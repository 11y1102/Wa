CREATE TABLE `attempts` (
	`key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ledger` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`request_id` text NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`delta` integer NOT NULL,
	`balance` integer NOT NULL,
	`note` text NOT NULL,
	`created_at` text NOT NULL,
	`reversal_of` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_request_id_unique` ON `ledger` (`request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `ledger_reversal_of_unique` ON `ledger` (`reversal_of`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`password` text NOT NULL
);
