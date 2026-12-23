import { sanitizeArticleHtml } from '../../lib/article-html'

export default defineEventHandler(async (event) => {
  await requireStudio(event)
  const { html } = await studioInput(event)
  if (typeof html !== 'string' || html.length > 100_000) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid HTML length' })
  }
  return { html: sanitizeArticleHtml(html) }
})
