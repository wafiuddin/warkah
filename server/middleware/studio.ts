export default defineEventHandler((event) => {
  if (!event.path.startsWith('/api/studio/') && !event.path.startsWith('/studio')) return
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  })
  if (event.method === 'GET' || event.method === 'HEAD') return

  const site = getHeader(event, 'sec-fetch-site')
  const origin = getHeader(event, 'origin')
  if ((site && site !== 'same-origin') || (origin && origin !== getRequestURL(event).origin)) {
    throw createError({ statusCode: 403, statusMessage: 'Same origin required' })
  }
})
