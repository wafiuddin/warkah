import { and, eq } from 'drizzle-orm'
import { media } from '../../db/community'

export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const input = await studioInput(event)
  const id = validId(input.id)
  const alt = requiredText(input.alt, 350)
  const credit = requiredText(input.credit, 180, true)
  const [saved] = await database()
    .update(media)
    .set({ alt, credit })
    .where(
      and(eq(media.id, id), viewer.role === 'writer' ? eq(media.ownerId, viewer.id) : undefined),
    )
    .returning({ id: media.id })
  if (!saved) throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  await recordActivity(viewer.id, 'media details', id)
  return { id, alt, credit, url: storedImage(id).url }
})
