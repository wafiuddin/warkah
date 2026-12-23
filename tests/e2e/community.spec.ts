import pkg from '../../package.json' with { type: 'json' }
import { randomUUID } from 'node:crypto'
import { expect, test, type APIRequestContext } from '@playwright/test'
import sharp from 'sharp'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable publication database',
)

const desk = '/api/admin/publication'
const credentials = (name: string) => ({
  name,
  email: randomUUID() + '@example.test',
  password: randomUUID(),
})
const post = async (client: APIRequestContext, url: string, data: object) => {
  const response = await client.post(url, { data })
  expect(response.status(), url).toBe(200)
  return response.json()
}

test('media access, placement, reader actions, moderation and daily counts follow publication status', async ({
  browser,
  page,
  request: guest,
  baseURL,
}) => {
  const owner = page.request
  const first = await browser.newPage({ baseURL })
  const other = await browser.newContext({ baseURL })
  const second = other.request
  const slug = 'river-' + randomUUID()
  const title = 'The river at dawn'
  const thread = '/api/community/' + slug
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const snapshot = async () => (await owner.get(desk)).json()
  await post(owner, '/api/studio/login', { password: process.env.WARKAH_STUDIO_PASSWORD })
  expect(await (await guest.get('/api/health')).json()).toEqual({
    version: pkg.version,
    database: 'ready',
  })
  const baseline = await snapshot()
  expect(baseline.week).toHaveLength(7)
  expect(baseline.week.every((day: { views: number }) => day.views === 0)).toBe(true)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/admin')
  await expect(page.getByText('Publish a story to see readership.')).toBeVisible()

  const one = credentials('Maya')
  const two = credentials('Sam')
  await post(first.request, '/api/account/register', one)
  const { viewer } = await post(second, '/api/account/register', two)
  expect((await first.request.get(desk)).status()).toBe(403)
  const image = await sharp({ create: { width: 16, height: 8, channels: 3, background: 'orange' } })
    .png()
    .toBuffer()
  const upload = await owner.post('/api/studio/images', {
    headers: { 'content-type': 'image/png' },
    data: image,
  })
  expect(upload.status()).toBe(200)
  const { url } = await upload.json()
  const media = { id: url.split('/').pop(), alt: 'Dawn on the river', credit: 'Maya' }
  await post(owner, '/api/studio/media', media)
  expect(await (await owner.get('/api/studio/media')).json()).toContainEqual({ ...media, url })
  expect((await first.request.get(url)).status()).toBe(404)
  expect((await first.request.get('/api/studio/media')).status()).toBe(403)
  const { id, version } = await post(owner, '/api/studio/articles', {
    title,
    slug,
    locale: 'en',
    status: 'published',
    html: '<p>Two boats crossed.</p>',
    metadata: { cover: url, alt: media.alt, credit: media.credit },
  })
  try {
    expect((await guest.get(url)).status()).toBe(200)
    await post(owner, desk, { action: 'category', name: 'Field notes', slug: 'field-notes' })
    await post(owner, desk, { action: 'tag', name: 'Rivers', slug: 'rivers' })
    await page.reload()
    await button('Stories').click()
    await page.getByRole('combobox', { name: 'Article', exact: true }).selectOption(id)
    await page.getByRole('combobox', { name: 'Category' }).selectOption({ label: 'Field notes' })
    for (const name of ['Rivers', 'Featured', 'Breaking news']) await page.getByLabel(name).check()
    await button('Save placement').click()
    await expect(page.getByRole('status')).toHaveText('Changes saved.')
    const live = await (await guest.get('/api/articles/' + slug)).json()
    expect(live).toMatchObject({ category: 'Field notes', tags: [{ name: 'Rivers' }] })
    expect((await guest.post(thread, { data: { action: 'save', enabled: true } })).status()).toBe(
      401,
    )
    await Promise.all([
      post(guest, thread, { action: 'view' }),
      post(guest, thread, { action: 'view' }),
    ])
    await first.goto('/articles/' + slug)
    await first.getByRole('button', { name: 'Save article' }).click()
    await expect(first.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    for (let i = 0; i < 2; i++) await post(first.request, thread, { action: 'like', enabled: true })
    expect(await (await second.get(thread)).json()).toMatchObject({
      saved: false,
      liked: false,
      likes: 1,
    })
    await first.getByLabel('Comment', { exact: true }).fill('An early start.')
    await first.getByRole('button', { name: 'Post comment' }).click()
    await expect(first.getByText('An early start.')).toBeVisible()
    await first.goto('/saved')
    await expect(first.getByRole('link', { name: title })).toBeVisible()
    expect(await (await second.get('/api/bookmarks')).json()).toEqual([])
    const { comments } = await (await guest.get(thread)).json()
    const report = { action: 'report', id: comments[0].id }
    expect((await first.request.post(thread, { data: report })).status()).toBe(400)
    await post(second, thread, report)
    const visible = async () => (await (await guest.get(thread)).json()).comments
    expect(await visible()).toEqual([])
    const stats = await snapshot()
    expect(stats.week.at(-1).views).toBe(3)
    expect(stats.stories.find((s: { id: string }) => s.id === id)).toMatchObject({
      views: 3,
      featured: true,
      breaking: true,
    })
    await page.reload()
    await expect(page.getByRole('row').filter({ hasText: title }).getByRole('cell')).toHaveText('3')
    await expect
      .poll(() =>
        page
          .locator('kc-bar-chart')
          .evaluate(
            (node) => (node as HTMLElement & { items: { value: number }[] }).items[0]?.value,
          ),
      )
      .toBe(3)
    await expect(page.locator('time[datetime]')).toHaveCount(7)
    await expect
      .poll(() =>
        page
          .locator('kc-line-chart')
          .evaluate((node) =>
            (node as HTMLElement & { items: { value: number }[] }).items.map((item) => item.value),
          ),
      )
      .toEqual(stats.week.map((row: { views: number }) => row.views))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await button('Comments').click()
    await expect(page.getByText('reported', { exact: true })).toBeVisible()
    await button('Restore').click()
    await expect.poll(visible).toHaveLength(1)
    await button('Remove').click()
    await expect.poll(visible).toHaveLength(0)
    await post(owner, '/api/admin/users', { id: viewer.id, role: 'editor' })
    await post(second, '/api/studio/login', two)
    expect(await (await second.get(desk)).json()).toMatchObject({ admin: false, events: [] })
    const config = { action: 'settings', ...baseline.config, registrationOpen: false }
    expect((await second.post(desk, { data: config })).status()).toBe(403)
    await post(owner, desk, config)
    expect((await guest.post('/api/account/register', { data: credentials('Lin') })).status()).toBe(
      403,
    )
  } finally {
    await post(owner, desk, { action: 'settings', ...baseline.config })
    await post(owner, '/api/studio/unpublish', { id, version })
    await other.close()
    await first.close()
  }
  expect((await guest.get(thread)).status()).toBe(404)
  expect((await guest.get(url)).status()).toBe(404)
  await post(guest, '/api/studio/login', one)
  expect(await (await guest.get('/api/bookmarks')).json()).toEqual([])
  expect((await snapshot()).week.at(-1).views).toBe(0)
})
