import { eq } from 'drizzle-orm'
import { users } from '../../db/accounts'
import { authors } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireViewer(event)
  const input = await studioInput(event, 4096)
  const name = accountName(input.name)
  const bio = requiredText(input.bio ?? viewer.bio, 500, true)
  await database().transaction(async (tx) => {
    const [profile] = await tx
      .update(users)
      .set({ name })
      .where(eq(users.id, viewer.id))
      .returning({ authorId: users.authorId })
    if (profile?.authorId) {
      await tx.update(authors).set({ name, bio }).where(eq(authors.id, profile.authorId))
    }
  })
  return requireViewer(event)
})
