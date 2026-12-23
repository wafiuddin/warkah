import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

export function connectDatabase() {
  for (const key of ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']) {
    if (!process.env[key]) throw new Error(`Set ${key} before connecting to PostgreSQL`)
  }

  return drizzle(new Pool({ connectionTimeoutMillis: 5000 }))
}
