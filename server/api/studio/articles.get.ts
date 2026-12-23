import { desc } from 'drizzle-orm'
import { articleRevisions } from '../../db/editorial'
import { articles } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const rows = await database()
    .select({ row: articles, revision: articleRevisions })
    .from(articles)
    .leftJoin(articleRevisions, latestCopy)
    .where(studioScope(viewer))
    .orderBy(desc(articles.updatedAt))
  return rows.map(({ row, revision }) => workingArticle(row, revision))
})
