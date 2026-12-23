import { frontPage } from '../../db/articles'
import { edition, publicUrl } from '../../lib/publication'

export default defineEventHandler(async (event) => {
  const locale = edition(getQuery(event).locale) ?? 'en'
  const front = process.env.PGDATABASE
    ? await frontPage(database(), new Date(), locale)
    : { lead: undefined, latest: [], breaking: [], trending: [], categories: [], tags: [] }

  return { ...front, canonical: publicUrl('/') }
})
