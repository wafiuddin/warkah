import { randomUUID } from 'node:crypto'
import { media } from '../../db/community'
import sharp from 'sharp'

const maxBytes = 5 * 1024 * 1024

// Reject other formats before passing the input to an image decoder.
function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg'
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png'
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
}

export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const length = getRequestHeader(event, 'content-length')
  if (!length || !/^\d+$/.test(length) || getRequestHeader(event, 'transfer-encoding')) {
    throw createError({ statusCode: 411, statusMessage: 'Content-Length required' })
  }
  if (Number(length) > maxBytes) {
    throw createError({ statusCode: 413, statusMessage: 'Images must be at most 5 MiB' })
  }

  const bytes = await readRawBody(event, false)
  if (!bytes?.length || bytes.length !== Number(length)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid image length' })
  }
  const type = imageType(bytes)
  if (!type || type !== getRequestHeader(event, 'content-type')?.toLowerCase()) {
    throw createError({ statusCode: 415, statusMessage: 'Expected a JPEG, PNG or WebP image' })
  }

  let encoded: Buffer
  try {
    const image = sharp(bytes, { limitInputPixels: 25_000_000 })
    const metadata = await image.metadata()
    if (`image/${metadata.format}` !== type) throw new Error('Invalid format')
    encoded = await image
      .rotate()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid image or over 25 megapixels' })
  }

  const id = randomUUID()
  const { put, url } = storedImage(id)
  await put(encoded).catch(mediaError)
  await database().insert(media).values({ id, ownerId: viewer.id })
  await recordActivity(viewer.id, 'upload', url)
  return { url }
})
