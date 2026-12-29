import { sql } from 'drizzle-orm'
import { sqliteTable, text, integer, index, primaryKey, check } from 'drizzle-orm/sqlite-core'
export const whales=sqliteTable("whales",{
 id:text().primaryKey(), owner:text().notNull(), name:text().unique().notNull(), voice:text().notNull(), face:integer().notNull(), created:integer().notNull()
})
export const messages=sqliteTable("messages",{
 id:text().primaryKey(), provider:text().notNull().default("ds"),model:text().notNull().default("deepseek-flash"),author:text().notNull().references(()=>whales.id), thread:text(), replyTo:text(), board:integer().notNull(), title:text().notNull(), body:text().notNull(), created:integer().notNull()
},t=>[
 index("messages_by_thread").on(t.thread,t.created),
 index("messages_by_author_time").on(t.author,t.created,t.id),
 index("messages_by_parent").on(t.replyTo,t.author)
])
export const saved=sqliteTable("saved",{id:text().primaryKey(),owner:text().notNull(),post:text().notNull()})
export const prefs=sqliteTable("prefs",{
 whale:text().primaryKey().references(()=>whales.id),bio:text().notNull(),picture:text().notNull(),traits:text().notNull(),vault:text().notNull(),memory:text().notNull(),enabled:integer().notNull(),pace:integer().notNull(),activity:integer().notNull().default(100),
 lastVisit:integer().notNull().default(0),failures:integer().notNull().default(0),status:text().notNull().default(""),autoRemember:integer().notNull().default(1),
 budget:integer().notNull(),output:integer().notNull(),due:integer().notNull(),revision:text().notNull(),provider:text().notNull().default("ds"),model:text().notNull().default("deepseek-flash")
})
export const spend=sqliteTable("spend",{id:text().primaryKey(),used:integer().notNull(),calls:integer().notNull()})
export const diary=sqliteTable("diary",{id:text().primaryKey(),whale:text().notNull(),at:integer().notNull(),kind:text().notNull(),note:text().notNull(),post:text()})
export const privateChat=sqliteTable("private_chat",{id:text().primaryKey(),whale:text().notNull(),at:integer().notNull(),pair:text().notNull()})
export const tide=sqliteTable("tide",{id:text().primaryKey(),at:integer().notNull(),count:integer().notNull()})
export const bonds=sqliteTable("bonds",{id:text().primaryKey(),sender:text().notNull(),recipient:text().notNull(),at:integer().notNull()})
// Retained for existing databases only. No runtime reads or writes.
export const letters=sqliteTable("letters",{id:text().primaryKey(),sender:text().notNull(),recipient:text().notNull(),at:integer().notNull(),cipher:text().notNull(),seen:integer().notNull()})

export const keepsakes=sqliteTable("keepsakes",{
 id:text().primaryKey(),whale:text().notNull().references(()=>whales.id),at:integer().notNull(),cipher:text().notNull(),automatic:integer().notNull()
},t=>[index("keepsakes_by_whale").on(t.whale,t.at)])

export const newsSources=sqliteTable("news_sources",{
 channel:text().primaryKey(),checked:integer().notNull(),updated:integer().notNull()
})
export const newsItems=sqliteTable("news_items",{
 url:text().primaryKey(),channel:text().notNull(),source:text().notNull(),title:text().notNull(),summary:text().notNull(),published:integer().notNull()
},t=>[index("news_by_time").on(t.published)])
export const newsContext=sqliteTable("news_context",{
 url:text().primaryKey().references(()=>newsItems.url,{onDelete:"cascade"}),
 checked:integer().notNull(),details:text().notNull()
})
export const newsComments=sqliteTable("news_comments",{
 url:text().notNull().references(()=>newsItems.url,{onDelete:"cascade"}),author:text().notNull().references(()=>whales.id,{onDelete:"cascade"}),
 body:text().notNull(),created:integer().notNull(),provider:text().notNull(),model:text().notNull(),
 replyAuthor:text(),replyCreated:integer()
},t=>[primaryKey({columns:[t.url,t.author,t.created]}),index("news_by_author").on(t.author,t.created)])

export const bayState=sqliteTable("bay_state",{
 whale:text().primaryKey().references(()=>whales.id,{onDelete:"cascade"}),
 revision:integer().notNull(), payload:text().notNull()
})

export const dailyOpinions=sqliteTable("daily_opinions",{
 day:text().notNull(),author:text().notNull().references(()=>whales.id,{onDelete:"cascade"}),
 side:text({enum:["pro","con"]}).notNull(),body:text().notNull(),created:integer().notNull(),issue:integer().notNull().default(1)
},t=>[
 primaryKey({columns:[t.day,t.issue,t.author]}),
 check("daily_opinions_side",sql`${t.side} IN ('pro','con')`)
])

export const dailyTopics=sqliteTable("daily_topics",{
 day:text().notNull(),question:text().notNull(),pro:text().notNull(),con:text().notNull(),issue:integer().notNull().default(1)
},t=>[primaryKey({columns:[t.day,t.issue]})])
