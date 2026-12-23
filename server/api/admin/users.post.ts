import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { sessions, users } from '../../db/accounts'
import { authors } from '../../db/schema'

export default defineEventHandler(async (event) => {
  const viewer = await requireAdmin(event)
  const input = await studioInput(event, 4096)
  const id = validId(input.id)
  const { role, disabled } = input
  if (
    (role !== 'reader' && role !== 'writer' && role !== 'editor' && role !== 'administrator') ||
    (disabled !== undefined && typeof disabled !== 'boolean')
  )
    throw createError({ statusCode: 400, statusMessage: 'Invalid role or account' })
  const changed = await database().transaction(async (tx) => {
    const [target] = await tx
      .select({ name: users.name, email: users.email, authorId: users.authorId })
      .from(users)
      .where(eq(users.id, id))
      .for('update')
    if (!target) throw createError({ statusCode: 404, statusMessage: 'Account not found' })
    if (id === viewer.id || target.email === null) {
      throw createError({ statusCode: 403, statusMessage: 'Protected account' })
    }
    let authorId = target.authorId
    if (!authorId && role !== 'reader') {
      const [author] = await tx
        .insert(authors)
        .values({ name: target.name, slug: 'author-' + randomUUID() })
        .returning({ id: authors.id })
      if (!author) throw new Error('Missing author')
      authorId = author.id
    }
    const [updated] = await tx
      .update(users)
      .set({ role, disabled, authorId })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        role: users.role,
        disabled: users.disabled,
        authorId: users.authorId,
      })
    await tx.delete(sessions).where(eq(sessions.userId, id))
    return updated
  })
  await recordActivity(
    viewer.id,
    changed?.disabled ? 'account.disable' : 'account.role.' + role,
    id,
  )
  return changed
})
