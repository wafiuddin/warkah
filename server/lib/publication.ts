// Canonical links use the operator's public origin, never a request's Host header.
export function publicUrl(path: string) {
  const origin = new URL(process.env.WARKAH_SITE_URL || 'http://127.0.0.1:3000')
  if (!['http:', 'https:'].includes(origin.protocol)) throw new Error('Invalid WARKAH_SITE_URL')
  return origin.origin + path
}

export function edition(value: unknown): 'en' | 'ms' | undefined {
  if (value === undefined || value === '') return
  if (value === 'en' || value === 'ms') return value
  throw createError({ statusCode: 400, statusMessage: 'Unsupported language' })
}

export function xml(text: string) {
  return text
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}
