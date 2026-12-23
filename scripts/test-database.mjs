import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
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
    run('server/db/migrate.ts')
    run('node_modules/vitest/vitest.mjs', 'run', 'tests/db')
  } finally {
    await admin.query(`DROP DATABASE "${database}"`)
  }
} finally {
  await admin.end()
}
