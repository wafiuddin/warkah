import { connectDatabase } from './client.ts'
import { seedArticles } from './fixtures.ts'

const db = connectDatabase()
try {
  await seedArticles(db)
  console.log('Warkah development articles ready.')
} finally {
  await db.$client.end()
}
