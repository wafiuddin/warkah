import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import sharp from 'sharp'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable studio database',
)

test.beforeEach(async ({ page }) => {
  const login = await page.request.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  expect(login.ok()).toBe(true)
})

async function submit(page: Page, endpoint: string, data: object) {
  const response = await page.request.post('/api/studio/' + endpoint, { data })
  expect(response.ok()).toBe(true)
  return response.json()
}

test('refresh unlocks a cancelled schedule and keeps newer local edits during a conflict', async ({
  page,
}) => {
  const title = 'Schedule ' + randomUUID().slice(0, 8)
  const submitted = await submit(page, 'articles', {
    title,
    slug: 'schedule-' + randomUUID(),
    locale: 'en',
    status: 'submitted',
    html: '<p>Morning</p>',
  })
  const approved = await submit(page, 'decisions', { ...submitted, action: 'approve' })
  const scheduled = await submit(page, 'decisions', {
    ...approved,
    action: 'schedule',
    scheduledAt: new Date(Date.now() + 86_400_000).toISOString(),
  })

  await page.goto('/studio')
  await page.getByRole('button', { name: title }).click()
  const body = page.getByLabel('HTML', { exact: true })
  const refresh = page.getByRole('button', { name: 'Refresh list' })
  await expect(body).toBeDisabled()
  const cancelled = await submit(page, 'decisions', { ...scheduled, action: 'cancel' })
  await refresh.click()
  await expect(body).toBeEditable()
  await expect(page.getByRole('button', { name: 'Cancel schedule' })).toHaveCount(0)

  await submit(page, 'articles', { ...cancelled, html: '<p>Afternoon</p>' })
  await body.fill('<p>Local change</p>')
  await refresh.click()
  await expect(page.getByRole('button', { name: 'Copy to a new draft' })).toBeVisible()
  await expect(body).toHaveValue('<p>Local change</p>')
})

test('saving an unrelated article preserves the failed-save recovery copy', async ({ page }) => {
  const id = randomUUID().slice(0, 8)
  const title = page.getByLabel('Title', { exact: true })
  const body = page.getByLabel('HTML', { exact: true })
  const save = page.getByRole('button', { name: 'Save draft' })
  await page.goto('/studio')
  await title.fill('Original ' + id)
  await body.fill('<p>Keep this draft</p>')
  await page.route(
    '**/api/studio/articles',
    (route) => route.fulfill({ status: 503, json: { statusMessage: 'Simulated error' } }),
    { times: 1 },
  )
  await save.click()
  await expect(page.getByRole('alert')).toHaveText('Simulated error')
  page.once('dialog', (dialog) => dialog.accept())
  await page.reload()
  const recover = page.getByRole('button', { name: 'Recover unsaved changes' })
  await expect(recover).toBeVisible()
  await title.fill('Second ' + id)
  await body.fill('<p>Another article</p>')
  await save.click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
  await recover.click()
  await expect(title).toHaveValue('Original ' + id)
  await expect(body).toHaveValue('<p>Keep this draft</p>')
  await save.click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
  await page.reload()
  await expect(page.getByRole('button', { name: 'Original ' + id })).toBeVisible()
  await expect(recover).toHaveCount(0)
})

test('visual links reuse selected text and uploaded images retain their library details', async ({
  page,
}) => {
  const alt = 'Market roof ' + randomUUID().slice(0, 8)
  await page.goto('/studio')
  await page.getByLabel('HTML', { exact: true }).fill('<p>Market guide</p>')
  await page.getByRole('button', { name: 'Visual editor' }).click()
  const body = page.getByRole('textbox', { name: 'Article body' })
  await body.click()
  await body.press('ControlOrMeta+a')
  await page.getByRole('button', { name: 'Link', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Link text')).toHaveValue('Market guide')
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  await page.getByRole('button', { name: 'HTML source' }).click()
  await page.getByRole('button', { name: 'Insert image' }).click()
  const buffer = await sharp({
    create: { width: 10, height: 10, channels: 3, background: 'green' },
  })
    .png()
    .toBuffer()
  await dialog
    .getByLabel('Image file')
    .setInputFiles({ name: 'roof.png', mimeType: 'image/png', buffer })
  await dialog.getByLabel('Alt text').fill(alt)
  await dialog.getByLabel('Image credit').fill('Photo by Min')
  await dialog.getByRole('button', { name: 'Add to article' }).click()
  await expect(dialog).toBeHidden()
  const entries = await (await page.request.get('/api/studio/media')).json()
  expect(entries).toContainEqual(expect.objectContaining({ alt, credit: 'Photo by Min' }))
})

test('a queued autosave cannot dismiss the blank-article publication error', async ({ page }) => {
  await page.clock.install()
  await page.goto('/studio')
  await page.getByLabel('Title', { exact: true }).fill('Empty ' + randomUUID().slice(0, 8))
  await page.getByLabel('HTML', { exact: true }).fill('<p>  <strong></strong></p>')
  const saves: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/api/studio/articles')) {
      saves.push(request.postDataJSON().status)
    }
  })
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Write the article first')
  await page.clock.fastForward(4500)
  await expect(page.getByRole('alert')).toHaveText('Write the article first')
  expect(saves).toEqual(['published'])
})
