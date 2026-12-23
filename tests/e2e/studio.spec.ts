import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import sharp from 'sharp'

test.skip(process.env.WARKAH_TEST_STUDIO !== '1', 'Requires the disposable studio database')

test('an editor can preview, save, publish and withdraw an illustrated story', async ({
  page,
  request: guest,
}) => {
  const id = randomUUID().slice(0, 8)
  const title = `River colours ${id}`
  const slug = `river-colours-${id}`
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const source = page.getByLabel('HTML', { exact: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/studio')
  expect((await guest.get('/api/studio/articles')).status()).toBe(401)
  await page.getByLabel('Studio password').fill(process.env.WARKAH_STUDIO_PASSWORD!)
  await button('Sign in').click()
  await button('New article').click()
  await page.getByLabel('Title').fill(title)
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(slug)
  await source.fill(
    '<p onclick="unsafe()">A <strong>blue river</strong>.</p><script>unsafe()</script>',
  )

  await button('Insert image').click()
  const dialog = page.getByRole('dialog')
  const buffer = await sharp({
    create: { width: 32, height: 16, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer()
  await dialog
    .getByLabel('Image file')
    .setInputFiles({ name: 'river.png', mimeType: 'image/png', buffer })
  await dialog.getByLabel('Alt text').fill('A stretch of blue water')
  await dialog.getByLabel('Caption').fill('The jetty at dawn')
  await button('Add to article').click()
  await expect(dialog).toBeHidden()
  await button('Preview').click()
  const preview = page.getByRole('article')
  await expect(preview.locator('strong')).toHaveText('blue river')
  await expect(preview.locator('script, [onclick]')).toHaveCount(0)
  await expect(preview.locator('figcaption')).toHaveText('The jetty at dawn')
  const image = preview.getByRole('img', { name: 'A stretch of blue water' })
  await image.scrollIntoViewIfNeeded()
  await expect(image).toHaveJSProperty('naturalWidth', 32)
  const url = (await image.getAttribute('src'))!
  expect(url).toMatch(/^\/api\/images\/[a-f0-9-]{36}$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button('Edit HTML').click()
  await button('Save draft').click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')

  async function expectPrivate() {
    expect((await guest.get(url)).status()).toBe(404)
    expect((await guest.get(`/articles/${slug}`)).status()).toBe(404)
    expect((await guest.get(`/api/articles/${slug}`)).status()).toBe(404)
    expect(await (await guest.get('/api/articles')).json()).not.toContainEqual(
      expect.objectContaining({ slug }),
    )
  }
  await expectPrivate()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.reload()
  await page.getByRole('button', { name: title }).click()
  await expect(source).toHaveValue(/<strong>blue river<\/strong>/)
  expect(await source.inputValue()).toContain(url)
  expect(await source.inputValue()).not.toContain('unsafe')
  await button('Publish').click()
  await expect(page.getByRole('link', { name: 'View article' })).toHaveAttribute(
    'href',
    `/articles/${slug}`,
  )
  expect(await (await guest.get('/api/articles')).json()).toContainEqual(
    expect.objectContaining({ title, slug }),
  )
  const article = await guest.get(`/articles/${slug}`)
  expect(article.status()).toBe(200)
  const html = await article.text()
  expect(html).toContain(title)
  expect(html).toContain('<strong>blue river</strong>')
  expect(html).toContain(url)
  expect(html).not.toContain('unsafe()')
  const photo = await guest.get(url)
  expect(photo.status()).toBe(200)
  expect(photo.headers()['content-type']).toContain('image/webp')
  expect(photo.headers()['cache-control']).toContain('no-store')

  // A partial media restore must never prevent taking a story offline.
  await unlink(join(process.env.WARKAH_UPLOAD_DIR!, url.split('/').pop() + '.webp'))
  page.once('dialog', (prompt) => prompt.accept())
  await button('Unpublish').click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
  await expectPrivate()
  await button('Sign out').click()
  await expect(page.getByLabel('Studio password')).toBeVisible()
  expect((await page.request.get('/api/studio/articles')).status()).toBe(401)
  expect(errors).toEqual([])
})

test('the studio rejects unauthorized writes, invalid files, duplicate slugs and stale edits', async ({
  request,
}) => {
  const post = (route: string, data: object) => request.post('/api/studio/' + route, { data })
  for (const endpoint of ['articles', 'unpublish', 'images', 'preview']) {
    expect((await post(endpoint, {})).status()).toBe(401)
  }
  expect((await post('login', { password: 'wrong' })).status()).toBe(401)
  expect((await post('login', { password: process.env.WARKAH_STUDIO_PASSWORD })).ok()).toBe(true)
  const crossOrigin = await request.post('/api/studio/preview', {
    headers: { origin: 'https://example.invalid' },
    data: { html: 'No' },
  })
  expect(crossOrigin.status()).toBe(403)
  const upload = await request.post('/api/studio/images', {
    headers: { 'content-type': 'image/png' },
    data: Buffer.from('this is not an image'),
  })
  expect(upload.status()).toBe(415)

  const data = {
    slug: 'cerita-' + randomUUID(),
    title: 'Di pasar',
    status: 'published',
    locale: 'ms',
    html: '<p>Pagi ini.</p>',
  }
  expect((await post('articles', { ...data, slug: '../private' })).status()).toBe(400)
  const created = await post('articles', data)
  expect(created.status()).toBe(200)
  expect((await post('articles', data)).status()).toBe(409)
  const saved = await created.json()
  expect((await post('unpublish', saved)).ok()).toBe(true)
  expect((await post('articles', saved)).status()).toBe(409)
  expect((await request.get('/api/articles/' + data.slug)).status()).toBe(404)
})

test('visual edits round-trip to HTML and preserve captions and unsupported source', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.request.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  await page.goto('/studio')
  await page.getByLabel('Title').fill('Pasar pagi')
  await page.getByLabel('Language').selectOption('ms')
  const source = page.getByLabel('HTML', { exact: true })
  const body = page.getByRole('textbox', { name: 'Article body' })
  await source.fill('<p>Buah tempatan</p>')
  await button('Visual editor').click()
  await expect(body).toHaveText('Buah tempatan')
  await body.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' di pasar')
  await button('Heading').click()
  await expect(body.locator('h2')).toHaveText('Buah tempatan di pasar')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await button('Insert image').click()
  const buffer = await sharp({
    create: { width: 20, height: 10, channels: 3, background: 'orange' },
  })
    .jpeg()
    .toBuffer()
  await page
    .getByLabel('Image file')
    .setInputFiles({ name: 'fruit.jpg', mimeType: 'image/jpeg', buffer })
  await page.getByLabel('Alt text').fill('Buah mangga')
  await page.getByLabel('Caption').fill('Pasar & gerai')
  await button('Add to article').click()
  await expect(body.locator('figcaption')).toHaveText('Pasar & gerai')
  await button('HTML source').click()
  expect(await source.inputValue()).toContain('<h2>Buah tempatan di pasar</h2>')
  expect(await source.inputValue()).toContain('alt="Buah mangga"')
  await button('Visual editor').click()
  await expect(body.locator('figcaption')).toHaveText('Pasar & gerai')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await button('Save draft').click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
  const table = '<table><tr><td>Pasar</td></tr></table>'
  await source.fill(table)
  await button('Visual editor').click()
  await expect(body.locator('td')).toHaveText('Pasar')
  await button('HTML source').click()
  const definition = '<dl><dt>Pasar</dt><dd>Market</dd></dl>'
  await source.fill(definition)
  await button('Visual editor').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(source).toHaveValue(definition)
  expect(errors).toEqual([])
})
