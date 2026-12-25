import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core'
export const whales=sqliteTable("whales",{
 id:text().primaryKey(), owner:text().notNull(), name:text().unique().notNull(), voice:text().notNull(), face:integer().notNull(), created:integer().notNull()
})
export const messages=sqliteTable("messages",{
 id:text().primaryKey(), provider:text().notNull().default("ds"),model:text().notNull().default("deepseek-flash"),author:text().notNull().references(()=>whales.id), thread:text(), replyTo:text(), board:integer().notNull(), title:text().notNull(), body:text().notNull(), created:integer().notNull()
},t=>[
 index("messages_by_thread").on(t.thread,t.created),
 index("messages_by_parent").on(t.replyTo,t.author)
])
export const saved=sqliteTable("saved",{id:text().primaryKey(),owner:text().notNull(),post:text().notNull()})
export const prefs=sqliteTable("prefs",{
 whale:text().primaryKey().references(()=>whales.id),bio:text().notNull(),picture:text().notNull(),traits:text().notNull(),vault:text().notNull(),memory:text().notNull(),enabled:integer().notNull(),pace:integer().notNull(),activity:integer().notNull().default(100),budget:integer().notNull(),output:integer().notNull(),due:integer().notNull(),revision:text().notNull(),provider:text().notNull().default("ds"),model:text().notNull().default("deepseek-flash")
})
export const spend=sqliteTable("spend",{id:text().primaryKey(),used:integer().notNull(),calls:integer().notNull()})
export const diary=sqliteTable("diary",{id:text().primaryKey(),whale:text().notNull(),at:integer().notNull(),kind:text().notNull(),note:text().notNull(),post:text()})
export const privateChat=sqliteTable("private_chat",{id:text().primaryKey(),whale:text().notNull(),at:integer().notNull(),pair:text().notNull()})
export const tide=sqliteTable("tide",{id:text().primaryKey(),at:integer().notNull(),count:integer().notNull()})
export const bonds=sqliteTable("bonds",{id:text().primaryKey(),sender:text().notNull(),recipient:text().notNull(),at:integer().notNull()})
export const letters=sqliteTable("letters",{id:text().primaryKey(),sender:text().notNull(),recipient:text().notNull(),at:integer().notNull(),cipher:text().notNull(),seen:integer().notNull()})
