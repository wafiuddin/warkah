import { resolve } from 'node:path'

const imageId = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

export function storedImage(id: string) {
  if (!imageId.test(id)) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }
  return {
    url: `/api/images/${id}`,
    path: resolve(process.env.WARKAH_UPLOAD_DIR || './uploads', `${id}.webp`),
  }
}
