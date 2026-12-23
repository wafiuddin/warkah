import { and, eq } from 'drizzle-orm'
import { users } from '../../db/accounts'
import { activity } from '../../db/community'
import { accountPasswordMatches, newRecoveryCode } from '../../utils/studio'

export default defineEventHandler(async (event) => {
  const { id, owner } = await requireViewer(event)
  if (owner) throw createError({ statusCode: 403, statusMessage: 'Use the installation password' })
  const { password } = await studioInput(event, 4096)
  const [account] = await database()
    .select({ passwordHash: users.passwordHash, recoveryHash: users.recoveryHash })
    .from(users)
    .where(eq(users.id, id))
  if (
    !account?.passwordHash ||
    !account.recoveryHash ||
    !(await accountPasswordMatches(password, account.passwordHash))
  ) {
    throw createError({ statusCode: 403, statusMessage: 'Confirm your current password' })
  }
  const { passwordHash, recoveryHash } = account
  const next = newRecoveryCode()
  await database().transaction(async (tx) => {
    const [updated] = await tx
      .update(users)
      .set({ recoveryHash: next.recoveryHash })
      .where(
        and(
          eq(users.id, id),
          eq(users.passwordHash, passwordHash),
          eq(users.recoveryHash, recoveryHash),
          eq(users.disabled, false),
        ),
      )
      .returning({ id: users.id })
    if (!updated) throw createError({ statusCode: 401, statusMessage: 'Sign in again' })
    await tx.insert(activity).values({ actorId: id, action: 'account.replace-code', subject: id })
  })
  return { recoveryCode: next.recoveryCode }
})
