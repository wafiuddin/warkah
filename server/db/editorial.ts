import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { articles } from './schema.ts'

export type ArticleCopy = Pick<
  typeof articles.$inferSelect,
  'title' | 'locale' | 'slug' | 'body' | 'metadata'
>

export const reviewState = pgEnum('review_state', [
  'draft',
  'submitted',
  'changes',
  'approved',
  'scheduled',
  'published',
])

// The latest working copy is identified by articles.version. Public readers only see articles.
export const articleRevisions = pgTable(
  'article_revisions',
  {
    articleId: uuid('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    copy: jsonb('copy').$type<ArticleCopy>().notNull(),
    state: reviewState('state').notNull(),
    action: text('action').notNull(),
    actorId: text('actor_id').notNull(),
    actorName: text('actor_name').notNull(),
    note: text('note').notNull().default(''),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.articleId, table.version] }),
    index('article_revisions_due_idx').on(table.scheduledAt),
  ],
)
