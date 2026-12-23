export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const id = getRouterParam(event, 'id') ?? ''
  const image = storedImage(id)
  if (!(await mayReadImage(id, await getViewer(event)))) {
    throw createError({ statusCode: 404, statusMessage: 'Image not found' })
  }

  const bytes = await image.read().catch(mediaError)
  setResponseHeaders(event, {
    'Content-Type': 'image/webp',
    'Content-Length': bytes.length,
    'X-Content-Type-Options': 'nosniff',
  })
  return bytes
})
