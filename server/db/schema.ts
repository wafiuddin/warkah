import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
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

export const locale = pgEnum('locale', ['en', 'ms'])
export const articleStatus = pgEnum('article_status', ['draft', 'scheduled', 'published'])

function publicFields() {
  return {
    id: uuid('id').defaultRandom().primaryKey(),
    slug: text('slug').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  }
}

export const authors = pgTable('authors', {
  ...publicFields(),
  name: text('name').notNull(),
  bio: text('bio').notNull().default(''),
})

export const categories = pgTable('categories', {
  ...publicFields(),
  name: text('name').notNull(),
})

export const tags = pgTable('tags', {
  ...publicFields(),
  name: text('name').notNull(),
})

export const articles = pgTable(
  'articles',
  {
    ...publicFields(),
    authorId: uuid('author_id')
      .notNull()
      .references(() => authors.id),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id),
    locale: locale('locale').notNull(),
    title: text('title').notNull(),
    version: integer('version').notNull().default(1),
    ownerId: uuid('owner_id'),
    metadata: jsonb('metadata')
      .$type<{
        description?: string
        cover?: string
        alt?: string
        credit?: string
        translationSlug?: string
      }>()
      .notNull()
      .default({}),
    featured: boolean('featured').notNull().default(false),
    breaking: boolean('breaking').notNull().default(false),
    views: integer('views').notNull().default(0),
    body: jsonb('body').$type<{ type: 'html'; html: string; images: string[] }>().notNull(),
    status: articleStatus('status').default('draft').notNull(),
    publishAt: timestamp('publish_at', { withTimezone: true }),
  },
  (table) => [
    check(
      'articles_require_publish_time',
      sql`${table.status} = 'draft' or ${table.publishAt} is not null`,
    ),
    index('articles_publication_idx').on(table.status, table.publishAt, table.slug),
    index('articles_owner_idx').on(table.ownerId),
  ],
)

export const articleTags = pgTable(
  'article_tags',
  {
    articleId: uuid('article_id')
      .notNull()
      .references(() => articles.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.articleId, table.tagId] })],
)
