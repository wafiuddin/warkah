import { eq } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { media } from '../db/community'
import { imageStorage } from '../lib/media-storage'

const imageId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function storedImage(id: string) {
  if (!imageId.test(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }
  return {
    url: `/api/images/${id}`,
    ...imageStorage(id),
  }
}

type Viewer = { id: string; role: string }

export async function mayReadImage(id: string, viewer: Viewer | null, db?: NodePgDatabase) {
  const { url } = storedImage(id)
  if (viewer?.role === 'administrator' || viewer?.role === 'editor') return true
  if (viewer?.role === 'writer') {
    const [image] = await (db ?? database())
      .select({ ownerId: media.ownerId })
      .from(media)
      .where(eq(media.id, id))
    if (image?.ownerId === viewer.id) return true
  }
  return isPublicImage(url, db)
}

export async function checkMedia(url: string, viewer: Viewer, tx: NodePgDatabase) {
  const id = url.slice('/api/images/'.length)
  const image = storedImage(id)
  if (image.url !== url || !(await mayReadImage(id, viewer, tx))) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }
  await image.check().catch(mediaError)
}

export function mediaError(
  error: NodeJS.ErrnoException & { $metadata?: { httpStatusCode?: number } },
): never {
  if (error.code === 'ENOENT' || error.$metadata?.httpStatusCode === 404) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }
  throw createError({ statusCode: 503, statusMessage: 'Image storage unavailable' })
}
