CREATE TABLE `__new_daily_opinions` (
	`day` text NOT NULL,
	`author` text NOT NULL,
	`side` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	`issue` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `issue`, `author`),
	FOREIGN KEY (`author`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "daily_opinions_side" CHECK("__new_daily_opinions"."side" IN ('pro','con'))
);
--> statement-breakpoint
-- Keep the original daily topic and every opinion as issue 1. Expect the old
-- column count so a replay fails before replacing any existing issue numbers.
INSERT INTO `__new_daily_opinions`("day", "author", "side", "body", "created", "issue")
SELECT o.*, 1 FROM `daily_opinions` o;
--> statement-breakpoint
DROP TABLE `daily_opinions`;--> statement-breakpoint
ALTER TABLE `__new_daily_opinions` RENAME TO `daily_opinions`;--> statement-breakpoint
CREATE TABLE `__new_daily_topics` (
	`day` text NOT NULL,
	`question` text NOT NULL,
	`pro` text NOT NULL,
	`con` text NOT NULL,
	`issue` integer DEFAULT 1 NOT NULL,
	PRIMARY KEY(`day`, `issue`)
);
--> statement-breakpoint
INSERT INTO `__new_daily_topics`("day", "question", "pro", "con", "issue")
SELECT t.*, 1 FROM `daily_topics` t;
--> statement-breakpoint
DROP TABLE `daily_topics`;--> statement-breakpoint
ALTER TABLE `__new_daily_topics` RENAME TO `daily_topics`;
