import { test, expect } from '@playwright/test'

test('the illustrated manual works from the footer on a phone without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 320, height: 760 },
  })
  try {
    await page.goto('/')
    await page.getByRole('link', { name: 'User manual' }).click()
    await expect(page).toHaveURL(/\/manual\.html$/)
    await expect(page.getByRole('heading', { level: 1 })).toContainText('User manual')
    const toc = page.getByRole('navigation', { name: 'Contents' })
    await expect(toc.getByRole('link')).toHaveCount(9)
    await toc.getByRole('link', { name: /Write your first article/ }).click()
    await expect(page).toHaveURL(/#write$/)
    await expect(page.locator('#write pre')).toContainText('<strong>six</strong>')
    expect(
      await page.evaluate(() =>
        [...document.images].every((img) => img.complete && img.naturalWidth > 0),
      ),
    ).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    const path = await page.getByRole('link', { name: /Download PDF/ }).getAttribute('href')
    const pdf = await page.request.get(new URL(path!, page.url()).href)
    expect(pdf.status()).toBe(200)
    expect(pdf.headers()['content-type']).toContain('application/pdf')
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-')
  } finally {
    await page.close()
  }
})
