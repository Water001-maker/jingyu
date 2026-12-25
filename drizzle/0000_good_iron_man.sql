CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`author` text NOT NULL,
	`thread` text,
	`board` integer NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`author`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `saved` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`post` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `whales` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`voice` text NOT NULL,
	`face` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `whales_name_unique` ON `whales` (`name`);