import { eq } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { editorialDefaults } from './articles.ts'
import { articles, articleTags, tags } from './schema.ts'

export function seedArticles(db: NodePgDatabase, now = new Date()) {
  return db.transaction(async (tx) => {
    const defaults = await editorialDefaults(tx)
    const tag = { slug: 'river', name: 'River' }
    await tx.insert(tags).values(tag).onConflictDoNothing()
    const [river] = await tx.select().from(tags).where(eq(tags.slug, tag.slug))
    if (!river) throw new Error('Missing river tag')

    const body = (html: string) => ({ type: 'html' as const, html, images: [] })
    const inserted = await tx
      .insert(articles)
      .values([
        {
          ...defaults,
          slug: 'first-crossing',
          title: 'The first crossing of the day',
          locale: 'en',
          status: 'published',
          publishAt: new Date('2026-01-01T00:00:00Z'),
          body: body(
            '<p>By six the ferryman has already made one trip. He carries the morning papers to the far bank, wrapped in a flour sack to keep them dry.</p>',
          ),
        },
        {
          ...defaults,
          slug: 'di-tepi-sungai',
          title: 'Di tepi sungai',
          locale: 'ms',
          status: 'draft',
          body: body('<p>Gerai di hujung jeti mula dibuka sebelum matahari terbit.</p>'),
        },
        {
          ...defaults,
          slug: 'after-the-rain',
          title: 'After the rain',
          locale: 'en',
          status: 'scheduled',
          publishAt: new Date(now.getTime() + 7 * 86_400_000),
          body: body('<p>The high water mark sits just below the painted sign at the jetty.</p>'),
        },
      ])
      .onConflictDoNothing()
      .returning({ id: articles.id })
    if (inserted.length) {
      await tx
        .insert(articleTags)
        .values(inserted.map(({ id }) => ({ articleId: id, tagId: river.id })))
    }
  })
}
