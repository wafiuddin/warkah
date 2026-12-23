import { and, eq, or, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { publishedBy } from '../db/articles'
import { connectDatabase } from '../db/client'
import { articles } from '../db/schema'

let connection: ReturnType<typeof connectDatabase> | undefined

export function database() {
  return (connection ??= connectDatabase())
}

export async function publicArticleId(slug: string | undefined) {
  const [article] = await database()
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.slug, slug ?? ''), publishedBy(new Date())))
  if (!article) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  return article.id
}

export async function isPublicImage(url: string, db?: NodePgDatabase) {
  if (!db && !process.env.PGDATABASE) return false
  const [match] = await (db ?? database())
    .select({ id: articles.id })
    .from(articles)
    .where(
      and(
        publishedBy(new Date()),
        or(sql`${articles.body}->'images' ? ${url}`, sql`${articles.metadata}->>'cover' = ${url}`),
      ),
    )
    .limit(1)
  return !!match
}
