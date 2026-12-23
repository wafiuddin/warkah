import { and, desc, eq } from 'drizzle-orm'
import { publishedBy } from '../db/articles'
import { bookmarks } from '../db/community'
import { articles } from '../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireViewer(event)
  return database()
    .select({ slug: articles.slug, title: articles.title, locale: articles.locale })
    .from(bookmarks)
    .innerJoin(articles, eq(bookmarks.articleId, articles.id))
    .where(and(eq(bookmarks.userId, viewer.id), publishedBy(new Date())))
    .orderBy(desc(bookmarks.createdAt))
})
