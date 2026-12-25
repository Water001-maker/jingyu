CREATE INDEX `messages_by_thread` ON `messages` (`thread`,`created`);--> statement-breakpoint
CREATE INDEX `messages_by_parent` ON `messages` (`replyTo`,`author`);