import { sql } from 'drizzle-orm'
import { boolean, check, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import { authors } from './schema.ts'

export const userRole = pgEnum('user_role', ['reader', 'writer', 'editor', 'administrator'])

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    // One reserved owner signs in with the installation password instead of an email.
    email: text('email').unique('users_email_unique', { nulls: 'not distinct' }),
    name: text('name').notNull(),
    role: userRole('role').notNull().default('reader'),
    authorId: uuid('author_id')
      .unique()
      .references(() => authors.id),
    passwordHash: text('password_hash'),
    recoveryHash: text('recovery_hash'),
    disabled: boolean('disabled').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'users_credentials',
      sql`
      (${table.email} is null and ${table.role} = 'administrator' and not ${table.disabled}
        and ${table.passwordHash} is null and ${table.recoveryHash} is null)
      or (${table.email} is not null and ${table.passwordHash} is not null and ${table.recoveryHash} is not null)
    `,
    ),
  ],
)

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expiry_idx').on(table.expiresAt),
  ],
)
