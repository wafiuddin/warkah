import { and, eq, ne, sql } from 'drizzle-orm'
import { publishedBy } from '../../db/articles'
import { articles } from '../../db/schema'
import { bookmarks, comments, dailyViews, reactions } from '../../db/community'

export default defineEventHandler(async (event) => {
  if (!process.env.PGDATABASE) {
    throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  }
  const input = await studioInput(event, 12_000)
  const slug = getRouterParam(event, 'slug')
  const db = database()
  if (input.action === 'view') {
    await db.transaction(async (tx) => {
      const [row] = await tx
        .update(articles)
        .set({ views: sql`${articles.views}+1`, updatedAt: sql`${articles.updatedAt}` })
        .where(and(eq(articles.slug, slug ?? ''), publishedBy(new Date())))
        .returning({ id: articles.id })
      if (!row) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
      await tx
        .insert(dailyViews)
        .values({ articleId: row.id, views: 1 })
        .onConflictDoUpdate({
          target: [dailyViews.day, dailyViews.articleId],
          set: { views: sql`${dailyViews.views} + 1` },
        })
    })
    return { ok: true }
  }
  const { id: userId } = await requireViewer(event)
  const articleId = await publicArticleId(slug)
  switch (input.action) {
    case 'save':
    case 'like': {
      if (typeof input.enabled !== 'boolean')
        throw createError({ statusCode: 400, statusMessage: 'Specify the desired state' })
      const table = input.action === 'save' ? bookmarks : reactions
      if (input.enabled) await db.insert(table).values({ articleId, userId }).onConflictDoNothing()
      else
        await db.delete(table).where(and(eq(table.userId, userId), eq(table.articleId, articleId)))
      break
    }
    case 'comment': {
      const content = requiredText(input.text, 1500)
      await db.insert(comments).values({ articleId, userId, content })
      break
    }
    case 'report': {
      const id = validId(input.id)
      const [reported] = await db
        .update(comments)
        .set({ status: 'reported', reportedBy: userId })
        .where(
          and(
            eq(comments.id, id),
            eq(comments.articleId, articleId),
            eq(comments.status, 'visible'),
            ne(comments.userId, userId),
          ),
        )
        .returning({ id: comments.id })
      if (!reported)
        throw createError({ statusCode: 400, statusMessage: 'Comment cannot be reported' })
      await recordActivity(userId, 'report', id)
      break
    }
    default:
      throw createError({ statusCode: 400, statusMessage: 'Unknown reader action' })
  }
  return { ok: true }
})
