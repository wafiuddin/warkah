import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { findPublicArticle, listPublicArticles } from '../../server/db/articles'
import { connectDatabase } from '../../server/db/client'
import { seedArticles } from '../../server/db/fixtures'
import { articles, articleTags } from '../../server/db/schema'

const db = connectDatabase()
const boundary = new Date('2026-01-01T08:00:00+08:00')

beforeAll(async () => {
  if (!/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? '')) {
    throw new Error('Use npm run test:db to create a disposable test database')
  }
  await seedArticles(db, boundary)
})
afterAll(() => db.$client.end())

it('repeats setup without replacing stories or duplicating tag assignments', async () => {
  const rows = await db.select().from(articles).orderBy(articles.slug)
  expect(rows.map((row) => row.status)).toEqual(['scheduled', 'draft', 'published'])
  expect(rows[0]?.publishAt?.getTime()).toBeGreaterThan(boundary.getTime())
  await seedArticles(db)
  expect(await db.select().from(articles).orderBy(articles.slug)).toEqual(rows)
  expect(await db.select().from(articleTags)).toHaveLength(3)
})

it('publishes at the exact instant for both lists and direct links', async () => {
  const before = new Date(boundary.getTime() - 1)
  expect(await listPublicArticles(db, before)).toEqual([])
  expect(await findPublicArticle(db, 'first-crossing', before)).toBeUndefined()
  expect(await listPublicArticles(db, boundary, 'ms')).toEqual([])
  expect(await listPublicArticles(db, boundary, 'en')).toMatchObject([{ slug: 'first-crossing' }])
  expect(await findPublicArticle(db, 'first-crossing', boundary)).toMatchObject({
    publishAt: boundary,
  })
})

it('rejects missing publication times and duplicate public slugs', async () => {
  for (const change of [{ publishAt: null }, { slug: 'after-the-rain' }]) {
    await expect(
      db.update(articles).set(change).where(eq(articles.slug, 'first-crossing')).execute(),
    ).rejects.toThrow()
  }
})

it('keeps drafts with a stale date and overdue scheduled articles private', async () => {
  await db.update(articles).set({ publishAt: boundary }).where(eq(articles.status, 'draft'))
  const later = new Date('2026-02-01T00:00:00Z')
  expect(await listPublicArticles(db, later)).toMatchObject([{ slug: 'first-crossing' }])
  for (const slug of ['di-tepi-sungai', 'after-the-rain']) {
    expect(await findPublicArticle(db, slug, later)).toBeUndefined()
  }
})
