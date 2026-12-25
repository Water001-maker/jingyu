CREATE TABLE `diary` (
	`id` text PRIMARY KEY NOT NULL,
	`whale` text NOT NULL,
	`at` integer NOT NULL,
	`kind` text NOT NULL,
	`note` text NOT NULL,
	`post` text
);
--> statement-breakpoint
CREATE TABLE `prefs` (
	`whale` text PRIMARY KEY NOT NULL,
	`bio` text NOT NULL,
	`picture` text NOT NULL,
	`traits` text NOT NULL,
	`vault` text NOT NULL,
	`memory` text NOT NULL,
	`enabled` integer NOT NULL,
	`pace` integer NOT NULL,
	`budget` integer NOT NULL,
	`output` integer NOT NULL,
	`due` integer NOT NULL,
	`revision` text NOT NULL,
	FOREIGN KEY (`whale`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `private_chat` (
	`id` text PRIMARY KEY NOT NULL,
	`whale` text NOT NULL,
	`at` integer NOT NULL,
	`pair` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `spend` (
	`id` text PRIMARY KEY NOT NULL,
	`used` integer NOT NULL,
	`calls` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tide` (
	`id` text PRIMARY KEY NOT NULL,
	`at` integer NOT NULL,
	`count` integer NOT NULL
);
