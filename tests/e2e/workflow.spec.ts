import { execFileSync, spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { Pool } from 'pg'

test.skip(
  process.env.WARKAH_TEST_STUDIO !== '1' ||
    !/^warkah_test_[a-f0-9]{32}$/.test(process.env.PGDATABASE ?? ''),
  'Requires the disposable studio database',
)

async function owner(client: APIRequestContext) {
  const login = await client.post('/api/studio/login', {
    data: { password: process.env.WARKAH_STUDIO_PASSWORD },
  })
  expect(login.status()).toBe(200)
}

async function send(client: APIRequestContext, route: string, data: object) {
  const response = await client.post('/api/studio/' + route, { data })
  expect(response.status(), route).toBe(200)
  return response.json()
}

test('writer submits, editor requests changes and only one concurrent approval wins', async ({
  page,
  request: admin,
  playwright,
  baseURL,
}) => {
  await owner(admin)
  const editor = await playwright.request.newContext({ baseURL })
  const writer = page.request
  try {
    for (const [client, role] of [
      [writer, 'writer'],
      [editor, 'editor'],
    ] as const) {
      const user = {
        name: role + ' team',
        email: randomUUID() + '@example.test',
        password: randomUUID(),
      }
      const registration = await client.post('/api/account/register', { data: user })
      expect(registration.ok()).toBe(true)
      const { viewer } = await registration.json()
      const promoted = await admin.post('/api/admin/users', { data: { id: viewer.id, role } })
      expect(promoted.ok()).toBe(true)
      await send(client, 'login', user)
    }
    const slug = 'penang-' + randomUUID()
    const input = {
      slug,
      locale: 'en',
      title: 'Across the strait',
      html: '<p>First draft</p>',
      status: 'draft',
    }
    const draft = await send(writer, 'articles', input)
    const submitted = await send(writer, 'decisions', { ...draft, action: 'submit' })
    expect(
      (
        await writer.post('/api/studio/decisions', { data: { ...submitted, action: 'approve' } })
      ).status(),
    ).toBe(403)
    const changes = await send(editor, 'decisions', {
      ...submitted,
      action: 'request',
      note: 'Check the ferry timetable',
    })
    expect(changes.state).toBe('changes')
    expect((await admin.get('/api/articles/' + slug)).status()).toBe(404)
    const revised = await send(writer, 'articles', {
      ...changes,
      status: 'submitted',
      html: '<p>Six in the morning</p>',
    })
    const approvals = await Promise.all(
      [editor, admin].map((c) =>
        c.post('/api/studio/decisions', { data: { ...revised, action: 'approve' } }),
      ),
    )
    expect(approvals.map((r) => r.status()).sort()).toEqual([200, 409])
    const approved = await approvals.find((r) => r.ok())!.json()
    const published = await send(editor, 'decisions', { ...approved, action: 'publish' })
    const live = async () => (await (await admin.get('/api/articles/' + slug)).json()).html
    expect(await live()).toBe(revised.html)
    const pending = await send(writer, 'articles', {
      ...published,
      status: 'submitted',
      html: '<p>Seven in the morning</p>',
    })
    expect(await live()).toBe(revised.html)
    const ready = await send(editor, 'decisions', { ...pending, action: 'approve' })
    const schedule = { ...ready, action: 'schedule' }
    expect(
      (
        await editor.post('/api/studio/decisions', {
          data: { ...schedule, scheduledAt: '2020-01-01T00:00:00Z' },
        })
      ).status(),
    ).toBe(400)
    const scheduled = await send(editor, 'decisions', {
      ...schedule,
      scheduledAt: new Date(Date.now() + 2000).toISOString(),
    })
    expect(scheduled.state).toBe('scheduled')
    expect(await live()).toBe(revised.html)
    await expect.poll(live, { timeout: 12000 }).toBe(pending.html)
    const history = await (await writer.get('/api/studio/history?id=' + draft.id)).json()
    expect(history[0].action).toBe('scheduled-publication')
    expect(history).toContainEqual(
      expect.objectContaining({ action: 'request', actor: 'editor team', note: changes.note }),
    )
    const restored = await send(writer, 'decisions', {
      id: draft.id,
      version: history[0].version,
      action: 'restore',
      revision: 1,
    })
    expect(restored.html).toBe(input.html)
    expect(restored.state).toBe('draft')
    expect(await live()).toBe(pending.html)
  } finally {
    await editor.dispose()
  }
})

test('autosave survives reload, and a failed manual save can be recovered in the same tab', async ({
  page,
}) => {
  await owner(page.request)
  const title = 'Wet market ' + randomUUID().slice(0, 8)
  const body = page.getByLabel('HTML', { exact: true })
  await page.goto('/studio')
  await page.getByLabel('Title', { exact: true }).fill(title)
  await body.fill('<p>Before closing</p>')
  await expect(page.getByRole('status')).toHaveText('Draft autosaved.', { timeout: 10000 })
  await page.reload()
  await page.getByRole('button', { name: title }).click()
  await expect(body).toHaveValue('<p>Before closing</p>')
  await page.route('**/api/studio/articles', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 503, json: { statusMessage: 'Save failed' } })
      : route.continue(),
  )
  await body.fill('<p>Fresh durian</p>')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('alert')).toHaveText('Save failed')
  await page.unroute('**/api/studio/articles')
  page.once('dialog', (prompt) => prompt.accept())
  await page.reload()
  await page.getByRole('button', { name: 'Recover unsaved changes' }).click()
  await expect(body).toHaveValue('<p>Fresh durian</p>')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await expect(page.getByRole('status')).toHaveText('Draft saved.')
})

test('overdue publication is recovered once across concurrent server restarts', async () => {
  const admin = new Pool()
  const name = 'warkah_test_' + randomUUID().replaceAll('-', '')
  const env = { ...process.env, PGDATABASE: name, NITRO_HOST: '127.0.0.1', NITRO_PORT: '0' }
  const db = new Pool({ database: name })
  try {
    await admin.query('CREATE DATABASE "' + name + '"')
    try {
      for (const script of ['migrate', 'seed'])
        execFileSync(process.execPath, ['server/db/' + script + '.ts'], { env })
      await db.query(
        "UPDATE articles SET publish_at = now() - interval '1 hour' WHERE status = 'scheduled'",
      )
      await db.query(`
        INSERT INTO article_revisions (article_id, version, copy, state, action, actor_id, actor_name, scheduled_at)
        SELECT id, version, jsonb_build_object('title', title, 'slug', slug, 'locale', locale,
          'body', body, 'metadata', metadata), 'scheduled', 'schedule', 'editor', 'Editor', publish_at
        FROM articles WHERE status = 'scheduled'
      `)
      const count = async () =>
        (
          await db.query(
            "SELECT count(*)::int AS n FROM article_revisions WHERE action = 'scheduled-publication'",
          )
        ).rows[0].n
      expect(await count()).toBe(0)
      const servers = [1, 2].map(() =>
        spawn(process.execPath, ['.output/server/index.mjs'], {
          env,
          stdio: ['ignore', 'pipe', 'inherit'],
        }),
      )
      try {
        await Promise.all(
          servers.map((worker) =>
            once(worker.stdout, 'data', { signal: AbortSignal.timeout(8000) }),
          ),
        )
        await expect.poll(count, { timeout: 10000 }).toBe(1)
        await new Promise((resolve) => setTimeout(resolve, 1200))
        expect(await count()).toBe(1)
        expect(
          (await db.query("SELECT status FROM articles WHERE slug='after-the-rain'")).rows[0]
            .status,
        ).toBe('published')
      } finally {
        await Promise.all(
          servers.map(async (worker) => {
            if (worker.exitCode !== null || worker.signalCode) return
            const closed = once(worker, 'exit')
            worker.kill()
            await closed
          }),
        )
      }
    } finally {
      await db.end()
      await admin.query('DROP DATABASE "' + name + '"')
    }
  } finally {
    await admin.end()
  }
})

test('blank formatting can be saved privately but cannot be submitted or published', async ({
  request,
}) => {
  await owner(request)
  const blank = {
    title: 'Missing body',
    slug: 'blank-' + randomUUID(),
    locale: 'en',
    html: '<p><br></p><p>&nbsp; &#8203;</p>',
    status: 'draft',
  }
  const draft = await send(request, 'articles', blank)
  const { id, version } = draft
  for (const status of ['submitted', 'published']) {
    const attempt = await request.post('/api/studio/articles', {
      data: { ...blank, id, version, status },
    })
    expect(attempt.status()).toBe(400)
  }
  const attempt = await request.post('/api/studio/decisions', {
    data: { id, version, action: 'submit' },
  })
  expect(attempt.status()).toBe(400)
  expect((await request.get('/api/articles/' + blank.slug)).status()).toBe(404)
  const withImage = await send(request, 'articles', {
    ...blank,
    id,
    version,
    html: '<figure><img src="https://example.test/market.webp" alt="A market"></figure>',
    status: 'submitted',
  })
  expect(withImage.state).toBe('submitted')
})
