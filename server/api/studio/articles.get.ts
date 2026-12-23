import { desc, ne } from 'drizzle-orm'
import { articles } from '../../db/schema'

export default defineEventHandler(async (event) => {
  requireStudio(event)
  const rows = await database()
    .select({
      id: articles.id,
      version: articles.version,
      slug: articles.slug,
      locale: articles.locale,
      status: articles.status,
      title: articles.title,
      body: articles.body,
    })
    .from(articles)
    .where(ne(articles.status, 'scheduled'))
    .orderBy(desc(articles.updatedAt))
  return rows.map(({ body, ...article }) => ({ ...article, html: body.html }))
})
