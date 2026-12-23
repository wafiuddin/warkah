import { and, desc, eq, lte } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { articles, authors, categories } from './schema.ts'

// A scheduled story needs an explicit transition to published, even when overdue.
export function publishedBy(at: Date) {
  return and(eq(articles.status, 'published'), lte(articles.publishAt, at))
}

const summary = {
  slug: articles.slug,
  title: articles.title,
  locale: articles.locale,
  publishAt: articles.publishAt,
}

export function listPublicArticles(db: NodePgDatabase, at: Date, locale?: 'en' | 'ms') {
  return db
    .select(summary)
    .from(articles)
    .where(and(publishedBy(at), locale && eq(articles.locale, locale)))
    .orderBy(desc(articles.publishAt), articles.slug)
    .limit(20)
}

export async function findPublicArticle(db: NodePgDatabase, slug: string, at: Date) {
  const [story] = await db
    .select({ ...summary, author: authors.name, body: articles.body })
    .from(articles)
    .innerJoin(authors, eq(articles.authorId, authors.id))
    .where(and(publishedBy(at), eq(articles.slug, slug)))
  return story
}

// A new single-editor installation has no contributors or sections yet.
export async function editorialDefaults(db: NodePgDatabase) {
  const author = { slug: 'editors', name: 'Warkah' }
  const category = { slug: 'journal', name: 'Journal' }
  await db.insert(authors).values(author).onConflictDoNothing()
  await db.insert(categories).values(category).onConflictDoNothing()
  const [defaults] = await db
    .select({ authorId: authors.id, categoryId: categories.id })
    .from(authors)
    .crossJoin(categories)
    .where(and(eq(authors.slug, author.slug), eq(categories.slug, category.slug)))
  if (!defaults) throw new Error('Missing editorial defaults')
  return defaults
}
