import { sql } from 'drizzle-orm'
import { version } from '../../package.json'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  if (!process.env.PGDATABASE) return { version, database: 'disabled' }
  try {
    await database().execute(sql`select 1 from article_daily_views limit 1`)
    return { version, database: 'ready' }
  } catch {
    setResponseStatus(event, 503)
    return { version, database: 'unavailable' }
  }
})
