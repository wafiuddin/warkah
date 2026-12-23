import { findPublicArticle } from '../../db/articles'
import { sanitizeArticleHtml } from '../../lib/article-html'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const article =
    process.env.PGDATABASE && slug
      ? await findPublicArticle(database(), slug, new Date())
      : undefined
  if (!article) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  const { body, ...summary } = article
  return { ...summary, html: sanitizeArticleHtml(body.html) }
})
