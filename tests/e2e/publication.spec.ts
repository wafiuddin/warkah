import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { connectDatabase } from '../../server/db/client'
import { articles, articleTags, authors, categories, tags } from '../../server/db/schema'

test('empty search, malformed filters and unavailable links have distinct responses', async ({
  request,
  page,
}) => {
  await page.goto('/search?q=' + randomUUID())
  await expect(page.getByText('No stories found.', { exact: false })).toBeVisible()
  for (const query of ['page=0', 'page=-1', 'locale=fr', 'tag=a&tag=b']) {
    expect((await request.get('/api/search?' + query)).status()).toBe(400)
  }
  expect((await request.get('/articles/' + randomUUID())).status()).toBe(404)
  expect((await request.get('/authors/' + randomUUID())).status()).toBe(404)
})

test('an old search link shows an unavailable filter until the reader clears it', async ({
  page,
}) => {
  const stale = 'retired-' + randomUUID()
  await page.goto('/search?tag=' + stale)
  const tag = page.locator('select[name=tag]')
  await expect(tag).toHaveValue(stale)
  await expect(tag.locator('option:checked')).toContainText('Unavailable')
  await expect(page.getByText('No stories found.', { exact: false })).toBeVisible()
  await tag.selectOption('')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page).not.toHaveURL(new RegExp(stale))
  await expect(tag).toHaveValue('')
})

test.describe('public edition', () => {
  test.skip(process.env.WARKAH_TEST_STUDIO !== '1', 'Requires the disposable database')
  const key = 'quay-' + randomUUID().slice(0, 8)
  const lead = key + '-lead'
  const translation = key + '-ms'
  const privateSlug = key + '-secret'
  const image = randomUUID()
  const origin = new URL(process.env.WARKAH_SITE_URL || 'http://127.0.0.1:3000').origin
  let db: ReturnType<typeof connectDatabase>

  test.beforeAll(async () => {
    if (
      !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? '') ||
      !process.env.WARKAH_UPLOAD_DIR
    ) {
      throw new Error('Run npm run test:studio with a disposable database and upload directory')
    }
    db = connectDatabase()
    await sharp({ create: { width: 60, height: 40, channels: 3, background: '#375648' } })
      .webp()
      .toFile(join(process.env.WARKAH_UPLOAD_DIR, image + '.webp'))
    await db.transaction(async (tx) => {
      const [author] = await tx
        .insert(authors)
        .values({ slug: key, name: 'Azra Yunus', bio: 'Reporting from Klang.' })
        .returning()
      const [category] = await tx
        .insert(categories)
        .values({ slug: key, name: 'Coast' })
        .returning()
      const [topic, hiddenTopic] = await tx
        .insert(tags)
        .values([
          { slug: key, name: 'Tides' },
          { slug: privateSlug, name: 'Pending topic' },
        ])
        .returning()
      const common = {
        authorId: author!.id,
        categoryId: category!.id,
        locale: 'en',
        status: 'published',
        publishAt: new Date('2025-06-16T04:00:00Z'),
        body: {
          type: 'html',
          html: '<p>Arrivals at the <em>jetty</em> &amp; qu<strong>ay</strong> ' + key + '</p>',
          images: [],
        },
      } satisfies Omit<typeof articles.$inferInsert, 'title' | 'slug'>
      const inserted = await tx
        .insert(articles)
        .values([
          {
            ...common,
            slug: lead,
            title: 'Boats & bridges',
            featured: true,
            breaking: true,
            views: 100,
            metadata: {
              description: 'From the harbour.',
              translationSlug: translation,
              cover: '/api/images/' + image,
              alt: 'Green ferry',
              credit: 'Photo by Azra',
            },
          },
          {
            ...common,
            slug: translation,
            title: 'Bot dan jambatan',
            locale: 'ms',
            metadata: { translationSlug: lead },
            body: { type: 'html', html: '<p>Bot di jeti.</p>', images: [] },
          },
          ...Array.from({ length: 10 }, (_, i) => ({
            ...common,
            slug: key + '-' + i,
            title: 'Tide chart ' + i,
            publishAt: new Date('2025-06-15T04:00:00Z'),
            metadata: { translationSlug: privateSlug },
          })),
          {
            ...common,
            slug: privateSlug,
            locale: 'ms',
            title: 'Hidden story',
            status: 'draft',
            featured: true,
            breaking: true,
            views: 1000,
          },
          {
            ...common,
            slug: key + '-future',
            title: 'Hidden story',
            publishAt: new Date('2999-01-01T00:00:00Z'),
            featured: true,
            breaking: true,
            views: 1000,
          },
          { ...common, slug: key + '-scheduled', title: 'Hidden story', status: 'scheduled' },
        ])
        .returning()
      await tx.insert(articleTags).values(
        inserted.map((article) => ({
          articleId: article.id,
          tagId: article.slug === privateSlug ? hiddenTopic!.id : topic!.id,
        })),
      )
    })
  })

  test.afterAll(async () => {
    if (!db) return
    try {
      const [author] = await db.select().from(authors).where(eq(authors.slug, key))
      if (author) {
        await db.delete(articles).where(eq(articles.authorId, author.id))
        await db.delete(authors).where(eq(authors.id, author.id))
        await db.delete(categories).where(eq(categories.slug, key))
        for (const slug of [key, privateSlug]) await db.delete(tags).where(eq(tags.slug, slug))
      }
    } finally {
      await db.$client.end()
    }
  })

  test('only visible content appears in the edition, related links, search, profiles and XML', async ({
    request,
  }) => {
    for (const path of [
      '/',
      '/api/articles',
      '/api/search/front?locale=ms',
      '/api/search?q=' + key,
      '/api/articles/' + key + '-0',
      '/authors/' + key,
      '/articles/' + lead,
      '/sitemap.xml',
      '/rss.xml',
    ]) {
      const response = await request.get(path)
      expect(response.status(), path).toBe(200)
      const text = await response.text()
      for (const forbidden of [
        privateSlug,
        key + '-scheduled',
        key + '-future',
        'Pending topic',
        'Hidden story',
      ]) {
        expect(text, path).not.toContain(forbidden)
      }
    }
    for (const slug of [privateSlug, key + '-scheduled', key + '-future']) {
      expect((await request.get('/articles/' + slug)).status()).toBe(404)
    }
    const sitemap = await (await request.get('/sitemap.xml')).text()
    expect(sitemap).toContain('<loc>' + origin + '/articles/' + lead + '</loc>')
    expect(sitemap).toContain('<loc>' + origin + '/authors/' + key + '</loc>')
    expect(await (await request.get('/robots.txt')).text()).toContain(origin + '/sitemap.xml')
    const rss = await (await request.get('/rss.xml?locale=en')).text()
    expect(rss).toContain('<title>Boats &amp; bridges</title>')
    expect(rss).not.toContain('/articles/' + translation)
    const malay = await (await request.get('/rss.xml?locale=ms')).text()
    expect(malay).toContain('<language>ms</language>')
    expect(malay).toContain('<link>' + origin + '/articles/' + translation + '</link>')
    expect(malay).not.toContain('/articles/' + lead)
    expect((await request.get('/rss.xml?locale=fr')).status()).toBe(400)
  })

  test('search matches rendered phrases across formatting, spaces and HTML entities', async ({
    request,
  }) => {
    const response = await request.get('/api/search', {
      params: { q: 'THE   Jetty & quay ' + key },
    })
    expect(response.ok()).toBe(true)
    const { results, hasNext } = await response.json()
    expect(results[0].slug).toBe(lead)
    expect(hasNext).toBe(true)
    const markup = await request.get('/api/search', { params: { q: '<em>jetty</em>' } })
    expect((await markup.json()).results).toEqual([])
    const excerpt = await request.get('/api/articles/' + key + '-0')
    expect((await excerpt.json()).description).toBe('Arrivals at the jetty & quay ' + key)
  })

  test('switching editions never pairs English headlines with Malay filters', async ({ page }) => {
    await page.goto('/')
    const englishLead = page.locator('h1 a[href="/articles/' + lead + '"]')
    await expect(englishLead).toBeVisible()
    const gate = Promise.withResolvers<void>()
    await page.route('**/api/search/front?locale=ms', async (route) => {
      await gate.promise
      await route.continue()
    })
    try {
      await page.getByRole('button', { name: 'Bahasa Melayu' }).click()
      await expect(page.getByRole('status')).toHaveText('Memuatkan berita…')
      await expect(englishLead).toHaveCount(0)
      await expect(page.locator('main a[href*="locale=ms"]')).toHaveCount(0)
    } finally {
      gate.resolve()
    }
    await expect(page.locator('main a[href="/articles/' + translation + '"]').first()).toBeVisible()
    await expect(englishLead).toHaveCount(0)
    await page
      .getByRole('navigation', { name: 'Kategori' })
      .getByRole('link', { name: 'Coast' })
      .click()
    await expect(page.locator('select[name=category]')).toHaveValue(key)
    await expect(page.locator('select[name=locale]')).toHaveValue('ms')
    await expect(page.locator('main li')).toHaveCount(1)
  })

  test('copy and manual sharing agree and follow translated article navigation', async ({
    page,
    baseURL,
  }) => {
    await page.addInitScript(() => {
      let value = ''
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (link: string) => {
            value = link
          },
          readText: async () => value,
        },
      })
    })
    const shareOrigin = process.env.WARKAH_SITE_URL ? origin : new URL(baseURL!).origin
    const url = shareOrigin + '/articles/' + lead
    await page.goto('/articles/' + lead + '?source=home#share')
    await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible()
    await page.getByRole('button', { name: 'Copy link' }).click()
    await expect(page.getByRole('button', { name: 'Link copied' })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url)
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined })
    })
    await page.getByRole('button', { name: 'Link copied' }).click()
    const field = page.getByRole('textbox', { name: 'Article link' })
    await expect(field).toHaveValue(url)
    await expect(field).toBeFocused()
    await expect(page.getByRole('button', { name: 'Copy link' })).toBeVisible()
    await page.getByRole('link', { name: 'Baca dalam Bahasa Melayu' }).click()
    await expect(page.locator('article h1')).toHaveText('Bot dan jambatan')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
      'href',
      origin + '/articles/' + translation,
    )
    await expect(page.locator('article')).toHaveAttribute('lang', 'ms')
    await expect(page.locator('main')).toHaveAttribute('lang', 'en')
    await expect(field).toHaveCount(0)
    await page.getByRole('button', { name: 'Copy link' }).click()
    await expect(field).toHaveValue(shareOrigin + '/articles/' + translation)
  })

  test('reading works in initial HTML with a translated alternate and a credited image', async ({
    browser,
    baseURL,
  }) => {
    const page = await browser.newPage({ baseURL, javaScriptEnabled: false })
    try {
      await page.goto('/articles/' + lead)
      await expect(page.locator('article em')).toHaveText('jetty')
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
        'href',
        origin + '/articles/' + lead,
      )
      await expect(page.locator('link[hreflang=ms]')).toHaveAttribute(
        'href',
        origin + '/articles/' + translation,
      )
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        'content',
        origin + '/api/images/' + image,
      )
      await expect(page.locator('meta[name=description]')).toHaveAttribute(
        'content',
        'From the harbour.',
      )
      await expect(page.getByRole('img', { name: 'Green ferry' })).toHaveJSProperty(
        'naturalWidth',
        60,
      )
      await expect(page.locator('article figcaption')).toHaveText('Photo by Azra')
      await expect(page.getByRole('heading', { name: 'Related stories' })).toBeVisible()
      await page.getByRole('link', { name: 'Baca dalam Bahasa Melayu' }).click()
      await expect(page.locator('article[lang=ms]')).toContainText('Bot di jeti.')
      await page.getByRole('link', { name: 'Azra Yunus' }).click()
      await expect(page.getByText('Reporting from Klang.')).toBeVisible()
    } finally {
      await page.close()
    }
  })

  test('keyboard search keeps all filters through paging, reading controls survive reload', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 780 })
    await page.goto('/search')
    await page.getByRole('searchbox').fill(key.toUpperCase())
    for (const name of ['category', 'tag', 'author']) {
      await page.locator('select[name=' + name + ']').selectOption(key)
    }
    await page.locator('select[name=locale]').selectOption('en')
    await page.getByRole('searchbox').press('Enter')
    await expect(page.locator('main li')).toHaveCount(10)
    await page.locator('a[rel=next]').press('Enter')
    await expect(page.locator('main li')).toHaveCount(1)
    await expect(page.getByRole('searchbox')).toHaveValue(key.toUpperCase())
    for (const name of ['category', 'tag', 'author']) {
      await expect(page.locator('select[name=' + name + ']')).toHaveValue(key)
    }
    await expect(page.locator('select[name=locale]')).toHaveValue('en')
    await page.locator('a[rel=prev]').press('Enter')
    await page.getByRole('link', { name: /Boats & bridges/ }).press('Enter')
    const enlarge = page.getByRole('button', { name: 'Increase text size' })
    await enlarge.press('Enter')
    await expect(enlarge).toBeDisabled()
    await page.reload()
    await expect(enlarge).toBeDisabled()
    await expect(page.getByRole('progressbar', { name: 'Reading progress' })).toBeAttached()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})
