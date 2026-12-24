import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { sessions, users } from '../../db/accounts'
import { activity } from '../../db/community'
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
  return database().transaction(async (tx) => {
    const fields = {
      id: users.id,
      role: users.role,
      disabled: users.disabled,
      authorId: users.authorId,
    }
    const [target] = await tx
      .select({ ...fields, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, id))
      .for('update')
    if (!target) throw createError({ statusCode: 404, statusMessage: 'Account not found' })
    if (id === viewer.id || target.email === null) {
      throw createError({ statusCode: 403, statusMessage: 'Protected account' })
    }
    const expected = input.expected
    if (
      expected !== undefined &&
      (!expected ||
        typeof expected !== 'object' ||
        !('role' in expected) ||
        expected.role !== target.role ||
        !('disabled' in expected) ||
        expected.disabled !== target.disabled)
    ) {
      throw createError({
        statusCode: 409,
        statusMessage: 'Account access changed',
        data: { role: target.role, disabled: target.disabled },
      })
    }
    if (target.role === role && (disabled === undefined || disabled === target.disabled)) {
      return { id, role, disabled: target.disabled, authorId: target.authorId }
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
      .returning(fields)
    await tx.delete(sessions).where(eq(sessions.userId, id))
    await tx.insert(activity).values({
      actorId: viewer.id,
      action: updated?.disabled ? 'account.disable' : 'account.role.' + role,
      subject: id,
    })
    return updated
  })
})
