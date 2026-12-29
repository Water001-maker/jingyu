CREATE TABLE `__new_news_comments` (
	`url` text NOT NULL,
	`author` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`replyAuthor` text,
	`replyCreated` integer,
	PRIMARY KEY(`url`, `author`, `created`),
	FOREIGN KEY (`url`) REFERENCES `news_items`(`url`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
-- Expect the six original columns. Replaying on an already upgraded database
-- must fail here, before dropping any existing reply references.
INSERT INTO `__new_news_comments` ("url","author","body","created","provider","model","replyAuthor","replyCreated")
SELECT c.*, NULL, NULL FROM `news_comments` c;
--> statement-breakpoint
DROP TABLE `news_comments`;--> statement-breakpoint
ALTER TABLE `__new_news_comments` RENAME TO `news_comments`;--> statement-breakpoint
CREATE INDEX `news_by_author` ON `news_comments` (`author`,`created`);
