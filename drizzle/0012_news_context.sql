CREATE TABLE `news_context` (
	`url` text PRIMARY KEY NOT NULL,
	`checked` integer NOT NULL,
	`details` text NOT NULL,
	FOREIGN KEY (`url`) REFERENCES `news_items`(`url`) ON UPDATE no action ON DELETE cascade
);
