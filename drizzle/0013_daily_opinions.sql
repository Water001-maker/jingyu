CREATE TABLE `daily_opinions` (
	`day` text NOT NULL,
	`author` text NOT NULL,
	`side` text NOT NULL,
	`body` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`day`, `author`),
	FOREIGN KEY (`author`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "daily_opinions_side" CHECK("daily_opinions"."side" IN ('pro','con'))
);
