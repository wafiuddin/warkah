import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: [
    './server/db/schema.ts',
    './server/db/accounts.ts',
    './server/db/editorial.ts',
    './server/db/community.ts',
  ],
  out: './drizzle',
})
