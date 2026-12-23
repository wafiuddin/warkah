import { readFile } from 'node:fs/promises'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { url, path } = storedImage(getRouterParam(event, 'id') ?? '')
  if (!(await hasStudioSession(event)) && !(await isPublicImage(url))) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }

  const bytes = await readFile(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      throw createError({ statusCode: 404, statusMessage: 'Image not found' })
    }
    throw error
  })
  setResponseHeaders(event, {
    'Content-Type': 'image/webp',
    'Content-Length': bytes.length,
    'X-Content-Type-Options': 'nosniff',
  })
  return bytes
})
