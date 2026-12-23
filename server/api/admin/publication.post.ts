import { eq } from 'drizzle-orm'
import { comments, settings } from '../../db/community'
import { articles, articleTags, categories, tags } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireEditor(event)
  const data = await studioInput(event, 16_000)
  const { action } = data
  const db = database()
  const bad = () => createError({ statusCode: 400, statusMessage: 'Check the supplied settings' })
  let subject: string
  try {
    if (action === 'moderate') {
      const id = validId(data.id)
      if (data.status !== 'visible' && data.status !== 'removed') throw bad()
      const [row] = await db
        .update(comments)
        .set({ status: data.status, reportedBy: null })
        .where(eq(comments.id, id))
        .returning({ id: comments.id })
      if (!row) throw bad()
      subject = id + ' ' + data.status
    } else if (action === 'placement') {
      const id = validId(data.id)
      const categoryId = validId(data.categoryId)
      const { featured, breaking } = data
      if (
        typeof featured !== 'boolean' ||
        typeof breaking !== 'boolean' ||
        !Array.isArray(data.tags) ||
        data.tags.length > 50
      )
        throw bad()
      const topics = [...new Set(data.tags.map(validId))]
      await db.transaction(async (tx) => {
        const [row] = await tx
          .update(articles)
          .set({ categoryId, featured, breaking })
          .where(eq(articles.id, id))
          .returning({ id: articles.id })
        if (!row) throw bad()
        await tx.delete(articleTags).where(eq(articleTags.articleId, id))
        if (topics.length)
          await tx.insert(articleTags).values(topics.map((tagId) => ({ articleId: id, tagId })))
      })
      subject = id
    } else {
      await requireAdmin(event)
      if (action === 'settings') {
        const title = requiredText(data.title, 60)
        const description = requiredText(data.description, 280)
        const registrationOpen = data.registrationOpen
        if (typeof registrationOpen !== 'boolean') throw bad()
        const fields = { title, description, registrationOpen }
        await db
          .insert(settings)
          .values(fields)
          .onConflictDoUpdate({ target: settings.id, set: fields })
        subject = title
      } else if (action === 'category' || action === 'tag') {
        const table = action === 'category' ? categories : tags
        const name = requiredText(data.name, 80)
        const slug = requiredText(data.slug, 80)
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw bad()
        const [row] = data.id
          ? await db
              .update(table)
              .set({ name })
              .where(eq(table.id, validId(data.id)))
              .returning({ id: table.id })
          : await db.insert(table).values({ name, slug }).returning({ id: table.id })
        if (!row) throw bad()
        subject = row.id
      } else throw bad()
    }
  } catch (error) {
    if (
      error instanceof Error &&
      ['23505', '23503'].includes((error.cause as { code?: string })?.code ?? '')
    ) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Check the slug or reload the available categories and tags',
      })
    }
    throw error
  }
  await recordActivity(viewer.id, action, subject)
  return { ok: true }
})
