CREATE TABLE `keepsakes` (
	`id` text PRIMARY KEY NOT NULL,
	`whale` text NOT NULL,
	`at` integer NOT NULL,
	`cipher` text NOT NULL,
	`automatic` integer NOT NULL,
	FOREIGN KEY (`whale`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `keepsakes_by_whale` ON `keepsakes` (`whale`,`at`);--> statement-breakpoint
ALTER TABLE `prefs` ADD `lastVisit` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `prefs` ADD `failures` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `prefs` ADD `status` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `prefs` ADD `autoRemember` integer DEFAULT 1 NOT NULL;