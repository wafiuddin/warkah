import { and, sql } from 'drizzle-orm'
import { publishedBy } from '../db/articles'
import { connectDatabase } from '../db/client'
import { articles } from '../db/schema'

let connection: ReturnType<typeof connectDatabase> | undefined

export function database() {
  return (connection ??= connectDatabase())
}

export async function isPublicImage(url: string) {
  if (!process.env.PGDATABASE) return false
  const [match] = await database()
    .select({ id: articles.id })
    .from(articles)
    .where(and(publishedBy(new Date()), sql`${articles.body}->'images' ? ${url}`))
    .limit(1)
  return !!match
}
