import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable publication database',
)

const desk = '/api/admin/publication'

test.beforeEach(async ({ page }) => {
  const login = await page.request.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  expect(login.ok()).toBe(true)
})

test('a placement saves all checked tags and removes only unchecked tags', async ({ page }) => {
  const suffix = randomUUID().slice(0, 8)
  const response = await page.request.post('/api/studio/articles', {
    data: {
      title: 'Around the market',
      slug: 'around-' + suffix,
      locale: 'en',
      html: '<p>At noon.</p>',
      status: 'draft',
    },
  })
  expect(response.ok()).toBe(true)
  const { id } = await response.json()
  const names = ['Produce', 'Vendors', 'Crafts'].map((name) => name + ' ' + suffix)
  for (const name of names) {
    const created = await page.request.post(desk, {
      data: { action: 'tag', name, slug: name.toLowerCase().replace(' ', '-') },
    })
    expect(created.ok()).toBe(true)
  }
  async function selectStory() {
    await page.goto('/admin')
    await page.getByRole('button', { name: 'Stories', exact: true }).click()
    await page.getByRole('combobox', { name: 'Article', exact: true }).selectOption(id)
  }
  async function save() {
    await page.getByRole('button', { name: 'Save placement' }).click()
    await expect(page.getByRole('status')).toHaveText('Changes saved.')
  }
  await selectStory()
  for (const name of names) await page.getByLabel(name).check()
  await save()
  await selectStory()
  for (const name of names) await expect(page.getByLabel(name)).toBeChecked()
  await page.getByLabel(names[0]!).uncheck()
  await page.getByLabel(names[2]!).uncheck()
  await save()
  await selectStory()
  for (const [i, name] of names.entries())
    await expect(page.getByLabel(name)).toBeChecked({ checked: i === 1 })
})

test('saving the publication name updates the masthead immediately', async ({ page }) => {
  const original = await (await page.request.get('/api/settings')).json()
  try {
    await page.goto('/admin')
    await page.getByRole('button', { name: 'Settings' }).click()
    await page.getByLabel('Publication name').fill('Weekend edition')
    await page.getByRole('button', { name: 'Save settings' }).click()
    await expect(page.getByRole('status')).toHaveText('Changes saved.')
    await expect(page.getByRole('banner').getByRole('link').first()).toHaveText('Weekend edition')
    await page.getByRole('link', { name: 'Weekend edition' }).click()
    await expect(page).toHaveTitle('Weekend edition')
  } finally {
    const restore = await page.request.post(desk, { data: { ...original, action: 'settings' } })
    expect(restore.ok()).toBe(true)
  }
})
