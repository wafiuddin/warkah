import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const source = new URL('../public/manual.html', import.meta.url)
const output = new URL('./manual/warkah-user-manual.pdf', source)
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(source.href)
  const missing = await page.evaluate(() => [
    ...Array.from(document.images)
      .filter((img) => !img.naturalWidth)
      .map((img) => img.src),
    ...Array.from(document.links)
      .filter((link) => link.hash && !document.getElementById(link.hash.slice(1)))
      .map((link) => link.hash),
  ])
  assert.deepEqual(missing, [], 'Check the images and chapter links in manual.html')
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
      'Manual overflows at ' + width + 'px',
    )
  }
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: 794, height: 1123 })
  await page.evaluate(() => document.fonts.ready)
  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll('main section'))
      .filter((section) => {
        const bottom = section.lastElementChild.getBoundingClientRect().bottom
        return section.getBoundingClientRect().bottom - bottom < 70
      })
      .map((section) => section.id),
  )
  assert.deepEqual(overflow, [], 'Shorten the overflowing chapters before printing')
  await page.pdf({
    path: fileURLToPath(output),
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  })
  console.log('Built ' + fileURLToPath(output))
} finally {
  await browser.close()
}
