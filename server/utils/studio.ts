import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { sessions, users } from '../db/accounts'
import { editorialDefaults } from '../db/articles'
import { articles, authors } from '../db/schema'

const cookie = 'warkah-studio'
const lifetime = 8 * 60 * 60
const viewerFields = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  authorId: users.authorId,
  bio: sql<string>`coalesce(${authors.bio}, '')`,
  owner: sql<boolean>`${users.email} is null`,
}

export function currentArticle({ id, version }: Record<string, unknown>) {
  if (
    typeof id !== 'string' ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) ||
    typeof version !== 'number' ||
    !Number.isSafeInteger(version) ||
    version < 1
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid article or version' })
  }
  return and(eq(articles.id, id), eq(articles.version, version))
}

export function articleConflict() {
  return createError({
    statusCode: 409,
    statusMessage: 'The article changed. Copy your edits and reload before saving.',
  })
}

export function accountEmail(value: unknown) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (email.length > 254 || /\p{Cc}/u.test(email) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid email' })
  }
  return email
}

export function accountName(value: unknown) {
  const name = typeof value === 'string' ? value.trim() : ''
  if (!name || name.length > 80 || /\p{Cc}/u.test(name)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid display name' })
  }
  return name
}

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

async function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  const key = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    )
  })
  return `scrypt-v1:${salt}:${key.toString('hex')}`
}

export function recoveryDigest(code: string) {
  return digest(code).toString('hex')
}

export function newRecoveryCode() {
  const recoveryCode = randomBytes(24).toString('base64url')
  return { recoveryCode, recoveryHash: recoveryDigest(recoveryCode) }
}

export async function accountPasswordMatches(password: unknown, hash?: string | null) {
  if (typeof password !== 'string' || password.length > 256) return false
  // Perform the same expensive derivation for an unknown address.
  const supplied = await hashPassword(password, hash?.split(':')[1])
  return !!hash && timingSafeEqual(digest(supplied), digest(hash))
}

export async function newCredentials(password: unknown) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 256) {
    throw createError({ statusCode: 400, statusMessage: 'Use 12 to 256 characters' })
  }
  return { ...newRecoveryCode(), passwordHash: await hashPassword(password) }
}

function sessionHash(token: string) {
  // Rotating the installation password also revokes existing sessions.
  return createHmac('sha256', process.env.WARKAH_STUDIO_PASSWORD ?? '')
    .update(token)
    .digest('hex')
}

function unauthorized() {
  return createError({ statusCode: 401, statusMessage: 'Sign in with valid credentials' })
}

export async function getViewer(event: H3Event) {
  const token = getCookie(event, cookie)
  if (!token || !process.env.PGDATABASE) return null
  const [viewer] = await database()
    .select(viewerFields)
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(authors, eq(users.authorId, authors.id))
    .where(
      and(
        eq(sessions.tokenHash, sessionHash(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.disabled, false),
      ),
    )
  return viewer ?? null
}

export async function requireViewer(event: H3Event) {
  const viewer = await getViewer(event)
  if (!viewer) throw unauthorized()
  return viewer
}

export async function accountInput(event: H3Event) {
  const viewer = await requireViewer(event)
  const input = await studioInput(event, 4096)
  // Another tab may have signed in to a different account since this form opened.
  if (input.viewerId !== undefined && input.viewerId !== viewer.id) {
    throw createError({ statusCode: 409, statusMessage: 'Account changed' })
  }
  return { viewer, input }
}

function forbidden() {
  return createError({ statusCode: 403, statusMessage: 'Insufficient permissions' })
}

export async function requireStudio(event: H3Event) {
  if (!process.env.PGDATABASE)
    throw createError({ statusCode: 503, statusMessage: 'Studio disabled' })
  const viewer = await requireViewer(event)
  if (viewer.role === 'reader') throw forbidden()
  return viewer
}

export async function requireEditor(event: H3Event) {
  const viewer = await requireStudio(event)
  if (viewer.role === 'writer') throw forbidden()
  return viewer
}

export async function requireAdmin(event: H3Event) {
  const viewer = await requireEditor(event)
  if (viewer.role !== 'administrator') throw forbidden()
  return viewer
}

// Credential changes, their audit records and the new session commit together.
export async function startSession(
  event: H3Event,
  passwordHash: string | null,
  account: string | ((tx: NodePgDatabase) => Promise<string>),
) {
  const previous = getCookie(event, cookie)
  const token = randomBytes(32).toString('hex')
  const viewer = await database().transaction(async (tx) => {
    const userId = typeof account === 'string' ? account : await account(tx)
    // A concurrent recovery or suspension must invalidate an in-flight sign-in too.
    const [user] = await tx
      .select(viewerFields)
      .from(users)
      .leftJoin(authors, eq(users.authorId, authors.id))
      .where(
        and(
          eq(users.id, userId),
          eq(users.disabled, false),
          passwordHash === null ? isNull(users.email) : eq(users.passwordHash, passwordHash),
        ),
      )
      .for('update', { of: users })
    if (!user) throw unauthorized()
    await tx
      .delete(sessions)
      .where(
        or(
          lte(sessions.expiresAt, new Date()),
          previous ? eq(sessions.tokenHash, sessionHash(previous)) : undefined,
        ),
      )
    await tx.insert(sessions).values({
      tokenHash: sessionHash(token),
      userId,
      expiresAt: new Date(Date.now() + lifetime * 1000),
    })
    return user
  })
  setCookie(event, cookie, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: getRequestProtocol(event) === 'https',
    path: '/api',
    maxAge: lifetime,
  })
  return viewer
}

export async function signInEditor(event: H3Event, password: unknown, email?: unknown) {
  if (!process.env.PGDATABASE)
    throw createError({ statusCode: 503, statusMessage: 'Accounts disabled' })
  if (typeof password !== 'string') throw unauthorized()
  if (email === undefined || email === '') {
    const expected = process.env.WARKAH_STUDIO_PASSWORD
    if (!expected || expected.length < 16) {
      throw createError({ statusCode: 503, statusMessage: 'Owner login disabled' })
    }
    if (!timingSafeEqual(digest(password), digest(expected))) throw unauthorized()
    return startSession(event, null, async (tx) => {
      const { authorId } = await editorialDefaults(tx)
      await tx
        .insert(users)
        .values({ role: 'administrator', name: 'Warkah', authorId })
        .onConflictDoNothing()
      const [owner] = await tx.select({ id: users.id }).from(users).where(isNull(users.email))
      if (!owner) throw unauthorized()
      return owner.id
    })
  }

  const [account] = await database()
    .select({ id: users.id, hash: users.passwordHash })
    .from(users)
    .where(eq(users.email, accountEmail(email)))
  if (!(await accountPasswordMatches(password, account?.hash)) || !account?.hash) {
    throw unauthorized()
  }
  return startSession(event, account.hash, account.id)
}

export async function signOutEditor(event: H3Event) {
  const token = getCookie(event, cookie)
  if (token && process.env.PGDATABASE) {
    await database()
      .delete(sessions)
      .where(eq(sessions.tokenHash, sessionHash(token)))
  }
  deleteCookie(event, cookie, { path: '/api' })
}

export async function studioInput(
  event: H3Event,
  maxSize = 650_000,
): Promise<Record<string, unknown>> {
  if (getHeader(event, 'content-type')?.split(';')[0] !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'Expected JSON' })
  }
  const length = Number(getHeader(event, 'content-length'))
  if (!length || length > maxSize || getHeader(event, 'transfer-encoding')) {
    throw createError({ statusCode: 413, statusMessage: 'Invalid request size' })
  }
  const input = await readBody(event)
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request' })
  }
  return input
}
