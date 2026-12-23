import { listPublicArticles } from '../db/articles'
import { edition, publicUrl, xml } from '../lib/publication'

export default defineEventHandler(async (event) => {
  const locale = edition(getQuery(event).locale)
  const { title, description } = await publicationSettings()
  const stories = process.env.PGDATABASE
    ? await listPublicArticles(database(), new Date(), locale)
    : []
  const items = stories.map((story) => {
    const link = xml(publicUrl('/articles/' + encodeURIComponent(story.slug)))
    return `<item>
<title>${xml(story.title)}</title>
<link>${link}</link>
<guid isPermaLink="true">${link}</guid>
<pubDate>${story.publishAt!.toUTCString()}</pubDate>
<category>${xml(story.category)}</category>
<description>${xml(story.description || story.title)}</description>
</item>`
  })
  setResponseHeader(event, 'Content-Type', 'application/rss+xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${xml(title)}</title>
<link>${xml(publicUrl('/'))}</link>
<description>${xml(description)}</description>
${locale ? '<language>' + locale + '</language>' : ''}
${items.join('\n')}
</channel></rss>`
})
