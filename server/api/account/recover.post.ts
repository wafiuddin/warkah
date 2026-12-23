import { and, eq } from 'drizzle-orm'
import { sessions, users } from '../../db/accounts'
import { activity } from '../../db/community'

export default defineEventHandler(async (event) => {
  if (!process.env.PGDATABASE)
    throw createError({ statusCode: 503, statusMessage: 'Accounts disabled' })
  const input = await studioInput(event, 4096)
  const email = accountEmail(input.email)
  const oldCode = typeof input.recoveryCode === 'string' ? input.recoveryCode.trim() : ''
  const { recoveryCode, recoveryHash, passwordHash } = await newCredentials(input.password)
  const viewer = await startSession(event, passwordHash, async (tx) => {
    // Replacing the code atomically permits only one recovery, even for simultaneous requests.
    const [user] = await tx
      .update(users)
      .set({ passwordHash, recoveryHash })
      .where(
        and(
          eq(users.email, email),
          eq(users.recoveryHash, recoveryDigest(oldCode)),
          eq(users.disabled, false),
        ),
      )
      .returning({ id: users.id })
    if (!user) throw createError({ statusCode: 401, statusMessage: 'Invalid account or code' })
    await tx.delete(sessions).where(eq(sessions.userId, user.id))
    await tx
      .insert(activity)
      .values({ actorId: user.id, action: 'account.recover', subject: user.id })
    return user.id
  })
  return { viewer, recoveryCode }
})
