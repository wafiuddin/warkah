// Per-process protection for single-host deployments. The reverse proxy owns client IP limits.
const writes = {
  auth: new Map<string, number>(),
  community: new Map<string, number>(),
  other: new Map<string, number>(),
}
let resetAt = Date.now() + 60_000

export default defineEventHandler((event) => {
  const url = getRequestURL(event)
  let path: string
  try {
    path = decodeURIComponent(url.pathname)
      .toLowerCase()
      .replace(/\/{2,}/g, '/')
      .replace(/\/$/, '')
  } catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid path' })
  }
  if (!/^\/(api|studio|account|admin|saved)(\/|$)/.test(path)) return
  setResponseHeaders(event, {
    'Cache-Control': 'private, no-store',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
  })
  if (event.method === 'GET' || event.method === 'HEAD') return

  const site = getHeader(event, 'sec-fetch-site')
  const origin = getHeader(event, 'origin')
  if ((site && site !== 'same-origin') || (origin && origin !== url.origin)) {
    throw createError({ statusCode: 403, statusMessage: 'Same origin required' })
  }

  const now = Date.now()
  if (now >= resetAt) {
    for (const bucket of Object.values(writes)) bucket.clear()
    resetAt = now + 60_000
  }
  const authentication = /^\/api\/(studio\/login|account\/(register|recover|recovery-code))$/.test(
    path,
  )
  const bucket = authentication
    ? writes.auth
    : path.startsWith('/api/community/')
      ? writes.community
      : writes.other
  const key = getRequestIP(event) ?? 'unknown'
  const count = bucket.get(key) ?? 0
  if (count >= (authentication ? 60 : 300) || (!count && bucket.size >= 10_000)) {
    setResponseHeader(event, 'Retry-After', Math.ceil((resetAt - now) / 1000))
    throw createError({ statusCode: 429, statusMessage: 'Try again later' })
  }
  bucket.set(key, count + 1)
})
