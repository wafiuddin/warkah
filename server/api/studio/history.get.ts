import { and, desc, eq } from 'drizzle-orm'
import { articleRevisions } from '../../db/editorial'
import { articles } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const id = validId(getQuery(event).id)
  const [row] = await database()
    .select({ id: articles.id })
    .from(articles)
    .where(and(eq(articles.id, String(id)), studioScope(viewer)))
  if (!row) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  return database()
    .select({
      version: articleRevisions.version,
      actor: articleRevisions.actorName,
      action: articleRevisions.action,
      note: articleRevisions.note,
      at: articleRevisions.createdAt,
      scheduledAt: articleRevisions.scheduledAt,
    })
    .from(articleRevisions)
    .where(eq(articleRevisions.articleId, row.id))
    .orderBy(desc(articleRevisions.version))
})
