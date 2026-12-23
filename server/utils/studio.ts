import { randomBytes, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'
import { and, eq } from 'drizzle-orm'
import { articles } from '../db/schema'

const cookie = 'warkah-studio'
const lifetime = 8 * 60 * 60
const sessions = new Map<string, number>()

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

export function studioPassword() {
  const password = process.env.WARKAH_STUDIO_PASSWORD
  if (!password || password.length < 16 || !process.env.PGDATABASE) {
    throw createError({ statusCode: 503, statusMessage: 'Studio disabled' })
  }
  return password
}

export function hasStudioSession(event: H3Event) {
  const token = getCookie(event, cookie)
  return !!token && (sessions.get(token) ?? 0) > Date.now()
}

export function requireStudio(event: H3Event) {
  studioPassword()
  if (!hasStudioSession(event)) {
    throw createError({ statusCode: 401, statusMessage: 'Sign in to the studio' })
  }
}

export function signInEditor(event: H3Event, password: unknown) {
  const expected = Buffer.from(studioPassword())
  const supplied = Buffer.from(typeof password === 'string' ? password : '')
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw createError({ statusCode: 401, statusMessage: 'Incorrect password' })
  }

  const now = Date.now()
  for (const [token, expires] of sessions) {
    if (expires <= now || token === getCookie(event, cookie)) sessions.delete(token)
  }
  const token = randomBytes(32).toString('hex')
  sessions.set(token, now + lifetime * 1000)
  setCookie(event, cookie, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: getRequestProtocol(event) === 'https',
    path: '/api',
    maxAge: lifetime,
  })
}

export function signOutEditor(event: H3Event) {
  sessions.delete(getCookie(event, cookie) ?? '')
  deleteCookie(event, cookie, { path: '/api' })
}

export async function studioInput(event: H3Event): Promise<Record<string, unknown>> {
  if (getHeader(event, 'content-type')?.split(';')[0] !== 'application/json') {
    throw createError({ statusCode: 415, statusMessage: 'Expected JSON' })
  }
  const length = Number(getHeader(event, 'content-length'))
  if (!length || length > 650_000 || getHeader(event, 'transfer-encoding')) {
    throw createError({ statusCode: 413, statusMessage: 'Invalid request size' })
  }
  const input = await readBody(event)
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid request' })
  }
  return input
}
