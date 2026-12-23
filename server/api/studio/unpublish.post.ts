import { and, eq, sql } from 'drizzle-orm'
import { articles } from '../../db/schema'

export default defineEventHandler(async (event) => {
  requireStudio(event)
  const existing = currentArticle(await studioInput(event))
  // Withdrawal must still work when the article or its media need repair.
  const [saved] = await database()
    .update(articles)
    .set({ status: 'draft', publishAt: null, version: sql`${articles.version} + 1` })
    .where(and(existing, eq(articles.status, 'published')))
    .returning({ version: articles.version })
  if (!saved) throw articleConflict()
  return saved
})
