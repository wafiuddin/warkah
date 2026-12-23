import { publicUrl } from '../lib/publication'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
  return `User-agent: *
Disallow: /api/studio/
Disallow: /studio
Disallow: /admin
Sitemap: ${publicUrl('/sitemap.xml')}
`
})
