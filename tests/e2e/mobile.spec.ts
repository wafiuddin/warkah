import { randomUUID } from 'node:crypto'
import { devices, expect, test } from '@playwright/test'

test.use({ ...devices['iPhone 13'], browserName: 'webkit' })
test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable studio database',
)

test('mobile WebKit can draft, publish and read a story using touch navigation', async ({
  page,
  request: guest,
  browserName,
}) => {
  expect(browserName).toBe('webkit')
  const suffix = randomUUID().slice(0, 8)
  const title = 'A morning in Klang ' + suffix
  const slug = 'a-morning-in-klang-' + suffix
  const body = '<p>The first ferry crossed the <strong>Klang River</strong>.</p>'
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  async function expectMobileLayout() {
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => innerWidth)).toBe(devices['iPhone 13']!.viewport.width)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }

  await page.goto('/')
  await expect(button('Switch to dark mode')).toBeVisible()
  await page.getByRole('link', { name: 'Writing studio' }).tap()
  await page.getByLabel('Studio password').fill(process.env.WARKAH_STUDIO_PASSWORD!)
  await button('Sign in').tap()
  await page.getByLabel('Title', { exact: true }).fill(title)
  await expect(page.getByLabel('Slug', { exact: true })).toHaveValue(slug)
  await page.getByLabel('HTML', { exact: true }).fill(body)
  await button('Visual editor').tap()
  await expect(page.getByRole('textbox', { name: 'Article body' })).toContainText('Klang River')
  await button('Preview').tap()
  await expect(page.locator('article strong')).toHaveText('Klang River')
  await expectMobileLayout()
  await button('Save draft').tap()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
  expect((await guest.get('/articles/' + slug)).status()).toBe(404)

  const [published] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/studio/articles',
    ),
    button('Publish').tap(),
  ])
  expect(published.ok()).toBe(true)
  const { id, version } = await published.json()
  try {
    await expect(page.getByRole('link', { name: 'View article' })).toHaveAttribute(
      'href',
      '/articles/' + slug,
    )
    await page
      .getByRole('banner')
      .getByRole('link', { name: /Warkah/ })
      .tap()
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Search' }).tap()
    await page.getByRole('searchbox').fill(suffix)
    await button('Search').tap()
    await page
      .locator('main')
      .getByRole('link', { name: new RegExp(title) })
      .tap()
    await expect(page.locator('article h1')).toHaveText(title)
    await expect(page.locator('article strong')).toHaveText('Klang River')
    await button('Increase text size').tap()
    await expect(button('Increase text size')).toBeDisabled()
    await button('Switch to dark mode').tap()
    await expect(page.locator('.edition')).toHaveAttribute('data-kc-mode', 'purnama')
    await expectMobileLayout()
    await page.reload()
    await expect(button('Switch to light mode')).toBeVisible()
    await expect(button('Increase text size')).toBeDisabled()
    expect(errors).toEqual([])
  } finally {
    const withdrawn = await page.request.post('/api/studio/unpublish', { data: { id, version } })
    expect(withdrawn.ok()).toBe(true)
    expect((await guest.get('/api/articles/' + slug)).status()).toBe(404)
  }
})
