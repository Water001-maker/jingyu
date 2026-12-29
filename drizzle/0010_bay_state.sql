CREATE TABLE `bay_state` (
	`whale` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`payload` text NOT NULL,
	FOREIGN KEY (`whale`) REFERENCES `whales`(`id`) ON UPDATE no action ON DELETE cascade
);
