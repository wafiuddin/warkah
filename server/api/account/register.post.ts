import { users } from '../../db/accounts'
import { activity } from '../../db/community'

export default defineEventHandler(async (event) => {
  if (!process.env.PGDATABASE || !(await publicationSettings()).registrationOpen) {
    throw createError({ statusCode: 403, statusMessage: 'Registration closed' })
  }
  const input = await studioInput(event, 4096)
  const name = accountName(input.name)
  const email = accountEmail(input.email)
  const { recoveryCode, passwordHash, recoveryHash } = await newCredentials(input.password)
  const viewer = await startSession(event, passwordHash, async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ name, email, passwordHash, recoveryHash })
      .onConflictDoNothing()
      .returning({ id: users.id })
    if (!user) throw createError({ statusCode: 409, statusMessage: 'Account unavailable' })
    await tx
      .insert(activity)
      .values({ actorId: user.id, action: 'account.register', subject: user.id })
    return user.id
  })
  return { viewer, recoveryCode }
})
