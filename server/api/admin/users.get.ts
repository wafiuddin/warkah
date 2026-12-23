import { asc, isNull } from 'drizzle-orm'
import { users } from '../../db/accounts'

export default defineEventHandler(async (event) => {
  const viewer = await requireAdmin(event)
  const rows = await database()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      disabled: users.disabled,
      owner: isNull(users.email),
    })
    .from(users)
    .orderBy(asc(users.name), asc(users.id))
  return rows.map((user) => ({ ...user, self: user.id === viewer.id }))
})
