import { articleText, findPublicArticle } from '../../db/articles'
import { sanitizeArticleHtml } from '../../lib/article-html'
import { publicUrl } from '../../lib/publication'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const article =
    process.env.PGDATABASE && slug
      ? await findPublicArticle(database(), slug, new Date())
      : undefined
  if (!article) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  const { body, translation, ...summary } = article
  const html = sanitizeArticleHtml(body.html)
  const text = articleText(html)
  const canonical = (slug: string) => publicUrl('/articles/' + encodeURIComponent(slug))
  const url = canonical(summary.slug)
  return {
    ...summary,
    html,
    description: summary.description || Array.from(text).slice(0, 180).join('') || summary.title,
    minutes: Math.max(1, Math.ceil(text.split(' ').length / 220)),
    canonical: url,
    shareUrl: process.env.WARKAH_SITE_URL ? url : undefined,
    socialImage: summary.cover ? publicUrl(summary.cover) : undefined,
    translation: translation ? { ...translation, canonical: canonical(translation.slug) } : null,
  }
})
