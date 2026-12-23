import { sql } from 'drizzle-orm'
import {
  boolean,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { articles } from './schema.ts'
import { users } from './accounts.ts'

export const dailyViews = pgTable(
  'article_daily_views',
  {
    day: date('day')
      .notNull()
      .default(sql`(current_timestamp at time zone 'Asia/Kuala_Lumpur')::date`),
    articleId: uuid('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    views: integer('views').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.day, t.articleId] }),
    index('article_daily_views_article_idx').on(t.articleId),
  ],
)

export const settings = pgTable('publication_settings', {
  id: integer('id').primaryKey().default(1),
  title: text('title').notNull(),
  description: text('description').notNull(),
  registrationOpen: boolean('registration_open').notNull().default(true),
})

export const media = pgTable('media', {
  id: uuid('id').primaryKey(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id),
  alt: text('alt').notNull().default(''),
  credit: text('credit').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const activity = pgTable('activity', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorId: uuid('actor_id').references(() => users.id),
  action: text('action').notNull(),
  subject: text('subject').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

function readerFields() {
  return {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    articleId: uuid('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  }
}

export const bookmarks = pgTable('bookmarks', readerFields(), (t) => [
  primaryKey({ columns: [t.userId, t.articleId] }),
])
export const reactions = pgTable('reactions', readerFields(), (t) => [
  primaryKey({ columns: [t.userId, t.articleId] }),
  index('reactions_article_idx').on(t.articleId),
])

export const commentStatus = pgEnum('comment_status', ['visible', 'reported', 'removed'])
export const comments = pgTable(
  'comments',
  {
    ...readerFields(),
    id: uuid('id').defaultRandom().primaryKey(),
    content: text('content').notNull(),
    status: commentStatus('status').notNull().default('visible'),
    reportedBy: uuid('reported_by').references(() => users.id),
  },
  (t) => [index('comments_article_idx').on(t.articleId, t.createdAt)],
)
