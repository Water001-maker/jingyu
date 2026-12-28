CREATE TABLE IF NOT EXISTS news_sources (
 channel TEXT PRIMARY KEY NOT NULL, checked INTEGER NOT NULL, updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS news_items (
 url TEXT PRIMARY KEY NOT NULL, channel TEXT NOT NULL, source TEXT NOT NULL,
 title TEXT NOT NULL, summary TEXT NOT NULL, published INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS news_by_time ON news_items(published);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS news_comments (
 url TEXT NOT NULL REFERENCES news_items(url) ON DELETE CASCADE,
 author TEXT NOT NULL REFERENCES whales(id) ON DELETE CASCADE,
 body TEXT NOT NULL, created INTEGER NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL,
 PRIMARY KEY (url,author)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS news_by_author ON news_comments(author,created);
