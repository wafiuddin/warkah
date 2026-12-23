import { randomUUID } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import sharp from 'sharp'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable publication database',
)

const kib = 1024
const key = randomUUID()
const editions = {
  en: {
    title: 'The morning crossing',
    enlarge: 'Increase text size',
    switch: 'Switch to dark mode',
    text: 'The ferry leaves the quay at six.',
  },
  ms: {
    title: 'Perjalanan pagi',
    enlarge: 'Besarkan teks',
    switch: 'Tukar kepada mod gelap',
    text: 'Feri bertolak dari jeti pada pukul enam.',
  },
}
const locales = ['en', 'ms'] as const
const articles: { id: string; version: number }[] = []
let editor: APIRequestContext
let cover: string

test.beforeAll(async ({ playwright, baseURL }) => {
  editor = await playwright.request.newContext({ baseURL })
  const login = await editor.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  expect(login.ok()).toBe(true)
  const image = await sharp({
    create: { width: 3072, height: 1536, channels: 3, background: '#a77942' },
  })
    .jpeg()
    .toBuffer()
  const upload = await editor.post('/api/studio/images', {
    headers: { 'content-type': 'image/jpeg' },
    data: image,
  })
  expect(upload.ok()).toBe(true)
  cover = (await upload.json()).url
  for (const locale of locales) {
    const { title, text } = editions[locale]
    const response = await editor.post('/api/studio/articles', {
      data: {
        slug: key + '-' + locale,
        title,
        locale,
        html: ('<p>' + text + '</p>').repeat(40),
        status: 'published',
        metadata: {
          cover,
          alt: 'Jetty',
          translationSlug: key + '-' + (locale === 'en' ? 'ms' : 'en'),
        },
      },
    })
    expect(response.ok()).toBe(true)
    const { id, version } = await response.json()
    articles.push({ id, version })
  }
})

test.afterAll(async () => {
  if (!editor) return
  try {
    for (const article of articles) {
      const response = await editor.post('/api/studio/unpublish', { data: article })
      expect(response.ok()).toBe(true)
    }
  } finally {
    await editor.dispose()
  }
})

// Measure the distinct production chunks the browser requests. Fetch the same URLs
// for reproducible gzip sizes even when the test server uses no transfer compression.
function measureScripts(page: Page) {
  const urls = new Set<string>()
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (/^\/_nuxt\/.*\.js$/.test(url.pathname)) urls.add(url.href)
  })
  return async () => {
    const snapshot = [...urls]
    urls.clear()
    const bodies = await Promise.all(
      snapshot.map(async (url) => {
        expect(new URL(url).origin).toBe(new URL(page.url()).origin)
        const response = await page.request.get(url)
        expect(response.ok()).toBe(true)
        return response.body()
      }),
    )
    return {
      bytes: bodies.reduce((total, body) => total + gzipSync(body).length, 0),
      visualEditor: bodies.some((body) => body.includes('ProseMirror')),
    }
  }
}

test('article, image and on-demand editor stay within production delivery budgets', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const readerScripts = measureScripts(page)
  const response = await page.goto('/articles/' + key + '-en')
  expect(response?.status()).toBe(200)
  const html = gzipSync(await response!.body()).length
  expect(html).toBeLessThanOrEqual(64 * kib)
  await expect(page.getByRole('button', { name: editions.en.switch })).toBeVisible()
  const reader = await readerScripts()
  expect(reader.bytes).toBeGreaterThan(0)
  expect(reader.bytes).toBeLessThanOrEqual(160 * kib)
  expect(reader.visualEditor).toBe(false)

  const image = await page.request.get(cover)
  expect(image.headers()['content-type']).toContain('image/webp')
  const bytes = await image.body()
  expect(bytes.length).toBeLessThanOrEqual(128 * kib)
  const metadata = await sharp(bytes).metadata()
  expect([metadata.width, metadata.height]).toEqual([2048, 1024])

  const studio = await browser.newPage({ baseURL, storageState: await editor.storageState() })
  try {
    const studioScripts = measureScripts(studio)
    await studio.goto('/studio')
    const visual = studio.getByRole('button', { name: 'Visual editor', exact: true })
    await expect(visual).toBeVisible()
    const source = await studioScripts()
    expect(source.bytes).toBeGreaterThan(0)
    expect(source.bytes).toBeLessThanOrEqual(180 * kib)
    expect(source.visualEditor).toBe(false)
    await visual.press('Enter')
    await expect(studio.getByRole('textbox', { name: 'Article body' })).toBeVisible()
    const lazy = await studioScripts()
    expect(lazy.visualEditor).toBe(true)
    expect(lazy.bytes).toBeLessThanOrEqual(180 * kib)
    await testInfo.attach('Delivery sizes in bytes', {
      contentType: 'application/json',
      body: JSON.stringify({
        html,
        cover: bytes.length,
        reader: reader.bytes,
        source: source.bytes,
        visual: lazy.bytes,
      }),
    })
  } finally {
    await studio.close()
  }
})

for (const locale of locales) {
  test(
    'keyboard, contrast and reduced motion at 200% equivalent width in ' + locale,
    async ({ page, baseURL }) => {
      // A 640 CSS pixel window at 200% page zoom reflows into 320 CSS pixels.
      await page.setViewportSize({ width: 320, height: 480 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.context().addCookies([{ name: 'warkah-language', value: locale, url: baseURL! }])
      await page.goto('/articles/' + key + '-' + locale)
      const copy = editions[locale]
      const mode = page.getByRole('button', { name: copy.switch })
      await expect(mode).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', locale)
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', copy.title)
      await expect(page.locator('article')).toContainText(copy.text)
      const enlarge = page.getByRole('button', { name: copy.enlarge })
      for (const appearance of ['suria', 'purnama']) {
        if (appearance === 'purnama') await mode.press('Enter')
        await expect(page.locator('.edition')).toHaveAttribute('data-kc-mode', appearance)
        await page.evaluate(() => document.fonts.ready)
        const checks = await page.locator('article').evaluate((article) => {
          const canvas = article.closest('.edition')!
          const luminance = (color: string) => {
            const [r, g, b] = color.match(/[\d.]+/g)!.map((n) => {
              const v = Number(n) / 255
              return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
            })
            return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
          }
          const background = luminance(getComputedStyle(canvas).backgroundColor)
          const ratios = ['.prose', 'h1', 'time', '.category'].map((selector) => {
            const foreground = luminance(getComputedStyle(article.querySelector(selector)!).color)
            return (
              (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05)
            )
          })
          const button = getComputedStyle(article.querySelector('button')!)
          return {
            contrast: Math.min(...ratios),
            overflow: document.documentElement.scrollWidth > innerWidth,
            transition: parseFloat(button.transitionDuration),
            reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
          }
        })
        expect(checks.contrast).toBeGreaterThanOrEqual(4.5)
        expect(checks.overflow).toBe(false)
        expect(checks.reduced).toBe(true)
        expect(checks.transition).toBeLessThanOrEqual(0.001)
      }
      await enlarge.focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
      await expect(enlarge).toBeFocused()
      await expect(enlarge).toHaveCSS('outline-style', 'solid')
      await page.keyboard.press('Enter')
      await expect(enlarge).toBeDisabled()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      )
    },
  )
}
