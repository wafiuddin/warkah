import { desc, eq } from 'drizzle-orm'
import { media } from '../../db/community'

export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const rows = await database()
    .select()
    .from(media)
    .where(viewer.role === 'writer' ? eq(media.ownerId, viewer.id) : undefined)
    .orderBy(desc(media.createdAt))
  return rows.map(({ id, alt, credit }) => ({ id, alt, credit, url: storedImage(id).url }))
})
