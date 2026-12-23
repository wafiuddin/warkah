import { expect, test } from '@playwright/test'

test('the letter can be read before JavaScript runs', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false })
  try {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'Dear reader,' })).toBeVisible()
    await expect(page.locator('article')).toContainText('a ferryman')
    await expect(page.locator('bdi[lang="ms-Arab"]')).toHaveAttribute('dir', 'rtl')
  } finally {
    await page.close()
  }
})

for (const width of [320, 1280]) {
  test(`Kencana controls keep their preferences after reload at ${width}px`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (entry) => {
      if (/hydration.*mismatch/i.test(entry.text())) errors.push(entry.text())
    })
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    const edition = page.locator('[data-kc-theme="kopi"]')
    const mode = page.getByRole('button', { name: 'Switch to dark mode' })
    await expect(mode).toBeVisible()
    await expect(edition).toHaveAttribute('data-kc-mode', 'suria')
    await mode.press('Enter')
    await page.getByRole('button', { name: 'Bahasa Melayu' }).press('Space')
    await expect(page.locator('html')).toHaveAttribute('lang', 'ms')
    await expect(edition).toHaveAttribute('data-kc-mode', 'purnama')

    const response = await page.reload()
    expect(await response?.text()).toContain('Buat pembaca,')
    await expect(page.getByRole('button', { name: 'Tukar kepada mod cerah' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Buat pembaca,' })).toBeVisible()
    await expect(edition).toHaveAttribute('data-kc-mode', 'purnama')
    await page.evaluate(() => document.fonts.ready)
    expect(
      await page.locator('.stamp').evaluate((img: HTMLImageElement) => img.naturalWidth),
    ).toBeGreaterThan(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(errors).toEqual([])
  })
}
