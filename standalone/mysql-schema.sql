CREATE TABLE IF NOT EXISTS `whales` (
  `id` VARCHAR(96) NOT NULL,
  `owner` VARCHAR(512) NOT NULL,
  `name` VARCHAR(128) NOT NULL,
  `voice` TEXT NOT NULL,
  `face` INT NOT NULL,
  `created` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `whales_name_unique` (`name`),
  KEY `whales_by_creation` (`created`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `messages` (
  `id` VARCHAR(96) NOT NULL,
  `author` VARCHAR(96) NOT NULL,
  `thread` VARCHAR(96) NULL,
  `board` INT NOT NULL,
  `title` TEXT NOT NULL,
  `body` MEDIUMTEXT NOT NULL,
  `created` BIGINT NOT NULL,
  `provider` VARCHAR(64) NOT NULL DEFAULT 'ds',
  `model` VARCHAR(128) NOT NULL DEFAULT 'deepseek-flash',
  `replyTo` VARCHAR(96) NULL,
  PRIMARY KEY (`id`),
  KEY `messages_by_thread` (`thread`, `created`),
  KEY `messages_by_parent` (`replyTo`, `author`),
  KEY `messages_by_author_time` (`author`, `created`, `id`),
  KEY `messages_by_time` (`created`),
  CONSTRAINT `messages_author_fk` FOREIGN KEY (`author`) REFERENCES `whales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `saved` (
  `id` VARCHAR(640) NOT NULL,
  `owner` VARCHAR(512) NOT NULL,
  `post` VARCHAR(96) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `saved_by_owner` (`owner`(96))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `diary` (
  `id` VARCHAR(128) NOT NULL,
  `whale` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  `kind` VARCHAR(64) NOT NULL,
  `note` TEXT NOT NULL,
  `post` VARCHAR(96) NULL,
  PRIMARY KEY (`id`),
  KEY `diary_by_whale_time` (`whale`, `at`),
  KEY `diary_by_whale_post` (`whale`, `post`, `kind`, `at`),
  KEY `diary_by_whale_kind` (`whale`, `kind`, `at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `prefs` (
  `whale` VARCHAR(96) NOT NULL,
  `bio` TEXT NOT NULL,
  `picture` MEDIUMTEXT NOT NULL,
  `traits` TEXT NOT NULL,
  `vault` MEDIUMTEXT NOT NULL,
  `memory` MEDIUMTEXT NOT NULL,
  `enabled` INT NOT NULL,
  `pace` INT NOT NULL,
  `budget` BIGINT NOT NULL,
  `output` INT NOT NULL,
  `due` BIGINT NOT NULL,
  `revision` VARCHAR(96) NOT NULL,
  `provider` VARCHAR(64) NOT NULL DEFAULT 'ds',
  `model` VARCHAR(128) NOT NULL DEFAULT 'deepseek-flash',
  `activity` INT NOT NULL DEFAULT 100,
  `lastVisit` BIGINT NOT NULL DEFAULT 0,
  `failures` INT NOT NULL DEFAULT 0,
  `status` VARCHAR(1024) NOT NULL DEFAULT '',
  `autoRemember` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`whale`),
  KEY `prefs_by_due` (`enabled`, `due`),
  CONSTRAINT `prefs_whale_fk` FOREIGN KEY (`whale`) REFERENCES `whales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `private_chat` (
  `id` VARCHAR(96) NOT NULL,
  `whale` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  `pair` MEDIUMTEXT NOT NULL,
  `rowid` BIGINT NOT NULL AUTO_INCREMENT,
  PRIMARY KEY (`id`),
  UNIQUE KEY `private_chat_rowid` (`rowid`),
  KEY `private_chat_by_whale` (`whale`, `at`, `rowid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `spend` (
  `id` VARCHAR(128) NOT NULL,
  `used` BIGINT NOT NULL,
  `calls` BIGINT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `tide` (
  `id` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  `count` BIGINT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `bonds` (
  `id` VARCHAR(256) NOT NULL,
  `sender` VARCHAR(96) NOT NULL,
  `recipient` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `bonds_by_sender` (`sender`, `recipient`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `letters` (
  `id` VARCHAR(96) NOT NULL,
  `sender` VARCHAR(96) NOT NULL,
  `recipient` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  `cipher` MEDIUMTEXT NOT NULL,
  `seen` INT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `keepsakes` (
  `id` VARCHAR(96) NOT NULL,
  `whale` VARCHAR(96) NOT NULL,
  `at` BIGINT NOT NULL,
  `cipher` MEDIUMTEXT NOT NULL,
  `automatic` INT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `keepsakes_by_whale` (`whale`, `at`),
  CONSTRAINT `keepsakes_whale_fk` FOREIGN KEY (`whale`) REFERENCES `whales` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `news_sources` (
  `channel` VARCHAR(96) NOT NULL,
  `checked` BIGINT NOT NULL,
  `updated` BIGINT NOT NULL,
  PRIMARY KEY (`channel`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `news_items` (
  `url` VARCHAR(640) NOT NULL,
  `channel` VARCHAR(96) NOT NULL,
  `source` VARCHAR(128) NOT NULL,
  `title` TEXT NOT NULL,
  `summary` TEXT NOT NULL,
  `published` BIGINT NOT NULL,
  PRIMARY KEY (`url`),
  KEY `news_by_time` (`published`),
  KEY `news_by_channel` (`channel`, `published`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `news_context` (
  `url` VARCHAR(640) NOT NULL,
  `checked` BIGINT NOT NULL,
  `details` TEXT NOT NULL,
  PRIMARY KEY (`url`),
  CONSTRAINT `news_context_url_fk` FOREIGN KEY (`url`) REFERENCES `news_items` (`url`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `news_comments` (
  `url` VARCHAR(640) NOT NULL,
  `author` VARCHAR(96) NOT NULL,
  `body` TEXT NOT NULL,
  `created` BIGINT NOT NULL,
  `provider` VARCHAR(64) NOT NULL,
  `model` VARCHAR(128) NOT NULL,
  `replyAuthor` VARCHAR(96) NULL,
  `replyCreated` BIGINT NULL,
  PRIMARY KEY (`url`, `author`, `created`),
  KEY `news_by_author` (`author`, `created`),
  CONSTRAINT `news_comments_url_fk` FOREIGN KEY (`url`) REFERENCES `news_items` (`url`) ON DELETE CASCADE,
  CONSTRAINT `news_comments_author_fk` FOREIGN KEY (`author`) REFERENCES `whales` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `bay_state` (
  `whale` VARCHAR(96) NOT NULL,
  `revision` INT NOT NULL,
  `payload` MEDIUMTEXT NOT NULL,
  PRIMARY KEY (`whale`),
  CONSTRAINT `bay_whale_fk` FOREIGN KEY (`whale`) REFERENCES `whales` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `daily_opinions` (
  `day` VARCHAR(10) NOT NULL,
  `author` VARCHAR(96) NOT NULL,
  `side` VARCHAR(3) NOT NULL,
  `body` TEXT NOT NULL,
  `created` BIGINT NOT NULL,
  `issue` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`day`, `issue`, `author`),
  CONSTRAINT `daily_opinions_author_fk` FOREIGN KEY (`author`) REFERENCES `whales` (`id`) ON DELETE CASCADE,
  CONSTRAINT `daily_opinions_side` CHECK (`side` IN ('pro','con'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;

CREATE TABLE IF NOT EXISTS `daily_topics` (
  `day` VARCHAR(10) NOT NULL,
  `question` TEXT NOT NULL,
  `pro` TEXT NOT NULL,
  `con` TEXT NOT NULL,
  `issue` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`day`, `issue`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_bin;
