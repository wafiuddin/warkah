import { execFileSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { connectDatabase } from '../server/db/client.ts'

// Never seed, reset or truncate the developer's database in a test.
const admin = connectDatabase().$client
const database = 'warkah_test_' + randomUUID().replaceAll('-', '')
const env = { ...process.env, PGDATABASE: database }
const run = (script, ...args) =>
  execFileSync(process.execPath, [script, ...args], { env, stdio: 'inherit' })

try {
  await admin.query(`CREATE DATABASE "${database}"`)
  try {
    run('server/db/migrate.ts')
    if (process.argv.includes('--studio')) {
      // The integration suite never reads or writes an operator's object store.
      env.WARKAH_S3_BUCKET = ''
      env.WARKAH_TEST_STUDIO = '1'
      env.WARKAH_STUDIO_PASSWORD = randomBytes(32).toString('hex')
      env.WARKAH_UPLOAD_DIR = await mkdtemp(join(tmpdir(), 'warkah-test-'))
      try {
        run('node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(3))
      } finally {
        await rm(env.WARKAH_UPLOAD_DIR, { recursive: true, force: true })
      }
    } else {
      run('server/db/migrate.ts')
      run('node_modules/vitest/vitest.mjs', 'run', 'tests/db')
    }
  } finally {
    await admin.query(`DROP DATABASE "${database}"`)
  }
} finally {
  await admin.end()
}
