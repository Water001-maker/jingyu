ALTER TABLE `messages` ADD `provider` text DEFAULT 'ds' NOT NULL;--> statement-breakpoint
ALTER TABLE `messages` ADD `model` text DEFAULT 'deepseek-flash' NOT NULL;--> statement-breakpoint
ALTER TABLE `prefs` ADD `provider` text DEFAULT 'ds' NOT NULL;--> statement-breakpoint
ALTER TABLE `prefs` ADD `model` text DEFAULT 'deepseek-flash' NOT NULL;