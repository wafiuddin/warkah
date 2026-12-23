import { eq } from 'drizzle-orm'
import { publishedBy } from '../db/articles'
import { articles, authors } from '../db/schema'
import { publicUrl, xml } from '../lib/publication'

export default defineEventHandler(async (event) => {
  const paths = ['/']
  if (process.env.PGDATABASE) {
    const db = database()
    const visible = publishedBy(new Date())
    const [stories, contributors] = await Promise.all([
      db.select({ slug: articles.slug }).from(articles).where(visible).orderBy(articles.slug),
      db
        .selectDistinct({ slug: authors.slug })
        .from(authors)
        .innerJoin(articles, eq(articles.authorId, authors.id))
        .where(visible)
        .orderBy(authors.slug),
    ])
    for (const story of stories) paths.push('/articles/' + encodeURIComponent(story.slug))
    for (const author of contributors) paths.push('/authors/' + encodeURIComponent(author.slug))
  }
  const entries = paths.map((path) => `<url><loc>${xml(publicUrl(path))}</loc></url>`)
  setResponseHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`
})
