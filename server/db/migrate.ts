import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { connectDatabase } from './client.ts'

const db = connectDatabase()
try {
  await migrate(db, { migrationsFolder: './drizzle' })
  console.log('Warkah migrations applied.')
} finally {
  await db.$client.end()
}
