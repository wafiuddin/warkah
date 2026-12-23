import { eq } from 'drizzle-orm'
import { settings, activity } from '../db/community'

const initial = {
  title: 'Warkah',
  description: 'A bilingual Malaysian publication',
  registrationOpen: true,
}

export async function publicationSettings() {
  if (!process.env.PGDATABASE) return initial
  const [row] = await database().select().from(settings).where(eq(settings.id, 1))
  return row ?? initial
}

export async function recordActivity(actorId: string | null, action: string, subject: string) {
  await database().insert(activity).values({ actorId, action, subject })
}

export function validId(id: unknown): string {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid identifier' })
  }
  return id
}

export function requiredText(value: unknown, max: number, allowEmpty = false) {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    (!allowEmpty && !value.trim()) ||
    value.includes('\0')
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Check the text and length' })
  }
  return value.trim()
}
