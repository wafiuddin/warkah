import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { Pool } from 'pg'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Only run in the disposable studio database',
)

function credentials(name: string) {
  return { name, email: randomUUID() + '@example.test', password: randomUUID() }
}

test('register, edit a profile and recover once, invalidating all earlier sessions', async ({
  page,
  request,
}) => {
  const user = credentials('Aida')
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/account')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('Create account').click()
  await page.getByLabel('Display name').fill(user.name)
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await button('Create account').click()
  const recovery = page.locator('main code')
  await expect(page.getByRole('region', { name: 'Save your recovery code' })).toBeFocused()
  const originalCode = await recovery.innerText()
  expect(originalCode.length).toBe(32)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  const account = await page.request.get('/api/account')
  expect(account.headers()['cache-control']).toContain('no-store')
  const viewer = await account.json()
  expect(viewer).toMatchObject({ role: 'reader', authorId: null, name: user.name })
  expect(viewer).not.toHaveProperty('passwordHash')
  expect(viewer).not.toHaveProperty('recoveryHash')
  const cookie = (await page.context().cookies()).find((c) => c.name === 'warkah-studio')
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/api' })
  await button('I saved my code').click()
  await page.getByLabel('Display name').fill('Aida Rahim')
  await button('Save profile').click()
  await expect(page.getByRole('status')).toHaveText('Profile saved.')
  await page.getByLabel('Display name').fill('Unsaved name')
  await expect(page.getByRole('status')).toHaveCount(0)
  await page.reload()
  await expect(page.getByLabel('Display name')).toHaveValue('Aida Rahim')
  await expect(recovery).toHaveCount(0)
  await page.getByText('Replace recovery code', { exact: true }).click()
  await page.getByLabel('Current password').fill(randomUUID())
  await button('Generate new code').click()
  await expect(page.getByRole('alert')).toHaveText('Check your current password.')
  await expect(recovery).toHaveCount(0)
  await page.getByLabel('Current password').fill(user.password)
  await button('Generate new code').click()
  const recoveryCode = await recovery.innerText()
  expect(recoveryCode !== originalCode).toBe(true)
  expect(
    (
      await request.post('/api/account/recover', { data: { ...user, recoveryCode: originalCode } })
    ).status(),
  ).toBe(401)
  await button('Sign out').click()
  await expect(button('Sign in')).toBeVisible()
  expect(await (await page.request.get('/api/account')).json()).toBeNull()

  const login = await request.post('/api/studio/login', { data: user })
  expect(login.status()).toBe(200)
  const password = randomUUID()
  await button('Recover account').click()
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Recovery code').fill(recoveryCode)
  await page.getByLabel('New password').fill(password)
  await button('Recover account').click()
  await expect(recovery).toBeVisible()
  expect((await recovery.innerText()) !== recoveryCode).toBe(true)
  expect(await (await request.get('/api/account')).json()).toBeNull()
  expect(
    (await request.post('/api/account/recover', { data: { ...user, recoveryCode } })).status(),
  ).toBe(401)
  expect((await request.post('/api/studio/login', { data: user })).status()).toBe(401)
  expect((await request.post('/api/studio/login', { data: { ...user, password } })).status()).toBe(
    200,
  )

  // Expire this account's rows while both clients still hold valid-looking cookies.
  const db = new Pool()
  try {
    const expired = await db.query(
      "update sessions set expires_at = now() - interval '1 second' where user_id = $1",
      [viewer.id],
    )
    expect(expired.rowCount).toBe(2)
  } finally {
    await db.end()
  }
  expect((await request.post('/api/account/profile', { data: { name: 'No' } })).status()).toBe(401)
  expect(await (await page.request.get('/api/account')).json()).toBeNull()
})

test('an old account tab cannot edit a different member after a sign-in change', async ({
  page,
}) => {
  const first = await page.request.post('/api/account/register', { data: credentials('Alya') })
  const { viewer } = await first.json()
  await page.route('**/api/account/registration', (route) => route.fulfill({ status: 503 }))
  await page.goto('/account')
  await expect(page.getByRole('alert')).toHaveText('Could not load your account.')
  await page.unroute('**/api/account/registration')
  await page.getByRole('button', { name: 'Reload account' }).click()
  await expect(page.getByLabel('Display name')).toHaveValue('Alya')
  const next = credentials('Amin')
  // A sign-in in another tab replaces the shared session cookie.
  expect((await page.request.post('/api/account/register', { data: next })).status()).toBe(200)
  const rotate = await page.request.post('/api/account/recovery-code', {
    data: { viewerId: viewer.id, password: next.password },
  })
  expect(rotate.status()).toBe(409)
  await page.getByLabel('Display name').fill('Alya Musa')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('alert')).toContainText('The signed-in account changed.')
  await page.getByRole('button', { name: 'Reload account' }).click()
  await expect(page.getByLabel('Display name')).toHaveValue(next.name)
})

test('closing registration while the form is open returns the visitor to sign-in', async ({
  page,
  request,
}) => {
  const desk = '/api/admin/publication'
  await request.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  const { config } = await (await request.get(desk)).json()
  const registration = (registrationOpen: boolean) =>
    request.post(desk, { data: { action: 'settings', ...config, registrationOpen } })
  const member = credentials('Anna')
  await page.goto('/account')
  const create = page.getByRole('button', { name: 'Create account' })
  await create.click()
  await page.getByLabel('Display name').fill(member.name)
  await page.getByLabel('Email').fill(member.email)
  await page.getByLabel('Password', { exact: true }).fill(member.password)
  try {
    expect((await registration(false)).status()).toBe(200)
    await create.click()
    await expect(page.getByText('Registration is closed.')).toBeVisible()
    await expect(create).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
    await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
  } finally {
    expect((await registration(config.registrationOpen)).status()).toBe(200)
  }
})

test('saving stale role changes cannot re-enable a suspended account', async ({
  page,
  request,
}) => {
  const member = credentials('Farid')
  const { viewer } = await (await request.post('/api/account/register', { data: member })).json()
  await page.request.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  await page.goto('/admin')
  await page.getByRole('button', { name: 'Users', exact: true }).click()
  const row = page.getByRole('form', { name: member.email })
  const save = row.getByRole('button', { name: 'Save access' })
  await expect(save).toBeDisabled()
  const access = (disabled: boolean) =>
    page.request.post('/api/admin/users', { data: { id: viewer.id, role: 'reader', disabled } })
  expect((await access(false)).status()).toBe(200)
  expect(await (await request.get('/api/account')).json()).toMatchObject({ id: viewer.id })
  await row.getByRole('combobox').selectOption('writer')
  expect((await access(true)).status()).toBe(200)
  await save.click()
  await expect(page.getByRole('alert')).toContainText('Access changed elsewhere.')
  await expect(row.getByRole('combobox')).toHaveValue('reader')
  await expect(row.getByRole('checkbox')).toBeChecked()
  await expect(save).toBeDisabled()
  expect((await request.post('/api/studio/login', { data: member })).status()).toBe(401)
})

test('only administrators manage access and writers cannot read or edit each other’s drafts', async ({
  browser,
  page,
  request,
  baseURL,
}) => {
  const owner = await (
    await request.post('/api/studio/login', {
      data: { password: process.env.WARKAH_STUDIO_PASSWORD },
    })
  ).json()
  expect(owner).toMatchObject({ owner: true, role: 'administrator' })
  const access = (id: string, role: string, disabled = false) =>
    request.post('/api/admin/users', { data: { id, role, disabled } })
  expect((await access(owner.id, 'reader')).status()).toBe(403)

  const first = page.request
  const second = await browser.newContext({ baseURL })
  try {
    expect((await first.get('/api/admin/users')).status()).toBe(401)
    const a = credentials('Amin')
    const b = credentials('Badrul')
    const registration = await first.post('/api/account/register', {
      data: { ...a, role: 'administrator' },
    })
    const { viewer } = await registration.json()
    expect(viewer.role).toBe('reader')
    expect((await first.get('/api/studio/articles')).status()).toBe(403)
    expect(
      (await first.post('/api/admin/users', { data: { id: viewer.id, role: 'editor' } })).status(),
    ).toBe(403)
    const forged = await first.post('/api/account/profile', {
      headers: { origin: 'https://example.invalid' },
      data: { name: 'No' },
    })
    expect(forged.status()).toBe(403)
    expect((await access(viewer.id, 'writer')).status()).toBe(200)
    expect((await first.get('/api/studio/articles')).status()).toBe(401)
    expect((await first.post('/api/studio/login', { data: a })).status()).toBe(200)
    const profile = { name: 'Amin Aziz', bio: 'Stories from Perlis' }
    expect((await first.post('/api/account/profile', { data: profile })).status()).toBe(200)

    const other = second.request
    const { viewer: writer } = await (await other.post('/api/account/register', { data: b })).json()
    expect((await access(writer.id, 'writer')).status()).toBe(200)
    expect((await other.post('/api/studio/login', { data: b })).status()).toBe(200)
    const data = {
      slug: 'morning-' + randomUUID(),
      title: 'Morning',
      locale: 'en',
      status: 'draft',
      html: '<p>Dawn</p>',
    }
    const draft = await (await first.post('/api/studio/articles', { data })).json()
    expect(draft.id).toBeTruthy()
    expect(await (await other.get('/api/studio/articles')).json()).toEqual([])
    expect((await other.get('/api/studio/history?id=' + draft.id)).status()).toBe(404)
    expect(
      (await other.post('/api/studio/articles', { data: { ...draft, title: 'Changed' } })).status(),
    ).toBe(404)
    const publish = { ...draft, status: 'published' }
    expect((await first.post('/api/studio/articles', { data: publish })).status()).toBe(403)
    expect((await access(writer.id, 'editor')).status()).toBe(200)
    await other.post('/api/studio/login', { data: b })
    expect((await other.get('/api/admin/users')).status()).toBe(403)
    const live = await other.post('/api/studio/articles', { data: publish })
    expect(live.status()).toBe(200)
    const story = await (await other.get('/api/articles/' + data.slug)).json()
    const author = await (await other.get('/api/authors/' + story.authorSlug)).json()
    expect(author).toMatchObject(profile)
    expect(JSON.stringify(author)).not.toContain(a.email)
    expect((await access(writer.id, 'editor', true)).status()).toBe(200)
    expect((await other.get('/api/studio/articles')).status()).toBe(401)
    expect((await other.post('/api/studio/login', { data: b })).status()).toBe(401)
    const users = await (await request.get('/api/admin/users')).json()
    expect(users.find((u: { id: string }) => u.id === writer.id)).toMatchObject({ disabled: true })
    expect(JSON.stringify(users)).not.toMatch(/passwordHash|recoveryHash/)
    expect(
      (await request.post('/api/studio/unpublish', { data: await live.json() })).status(),
    ).toBe(200)
  } finally {
    await second.close()
  }
})
