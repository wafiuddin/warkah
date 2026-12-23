import { access } from 'node:fs/promises'
import { and, eq, ne, sql } from 'drizzle-orm'
import { editorialDefaults } from '../../db/articles'
import { articles } from '../../db/schema'
import { articleImageUrls, sanitizeArticleHtml } from '../../lib/article-html'

export default defineEventHandler(async (event) => {
  requireStudio(event)
  const input = await studioInput(event)
  const { id, slug, locale, status } = input
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (
    (id !== undefined &&
      (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id))) ||
    !title ||
    title.length > 180 ||
    typeof slug !== 'string' ||
    slug.length > 120 ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
    (locale !== 'en' && locale !== 'ms') ||
    (status !== 'draft' && status !== 'published') ||
    typeof input.html !== 'string' ||
    input.html.length > 100_000
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Check the article fields' })
  }

  const html = sanitizeArticleHtml(input.html)
  if (html.length > 100_000 || (status === 'published' && !html.trim())) {
    throw createError({ statusCode: 400, statusMessage: 'Check the article content and length' })
  }
  const images = articleImageUrls(html)
  for (const url of images) {
    const { path } = storedImage(url.slice('/api/images/'.length))
    await access(path).catch(() => {
      throw createError({ statusCode: 400, statusMessage: 'Uploaded image not found' })
    })
  }

  const fields = { title, slug, locale, status, body: { type: 'html', html, images } } as const
  try {
    const [saved] = await database().transaction(async (tx) => {
      if (id) {
        // Editing a live article keeps its original publication date.
        const publishAt =
          status === 'published' ? sql`coalesce(${articles.publishAt}, now())` : null
        return tx
          .update(articles)
          .set({ ...fields, publishAt })
          .where(and(eq(articles.id, id), ne(articles.status, 'scheduled')))
          .returning({ id: articles.id })
      }
      return tx
        .insert(articles)
        .values({
          ...(await editorialDefaults(tx)),
          ...fields,
          publishAt: status === 'published' ? new Date() : null,
        })
        .returning({ id: articles.id })
    })
    if (!saved) throw createError({ statusCode: 404, statusMessage: 'Article unavailable' })
    return { id: saved.id, title, slug, locale, status, html }
  } catch (error) {
    if (error instanceof Error && (error.cause as { code?: string })?.code === '23505') {
      throw createError({ statusCode: 409, statusMessage: 'Choose a different slug' })
    }
    throw error
  }
})
