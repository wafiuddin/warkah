import { publicFilters, searchArticles } from '../../db/articles'
import { edition } from '../../lib/publication'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  function field(key: string) {
    const value = query[key]
    if (value === undefined || value === '') return
    if (typeof value !== 'string' || value.length > 160 || value.includes('\0')) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid search filter' })
    }
    return value.trim() || undefined
  }

  const rawPage = field('page') ?? '1'
  if (!/^[1-9]\d{0,5}$/.test(rawPage)) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid page' })
  }
  const page = Number(rawPage)
  const filters = {
    q: field('q'),
    locale: edition(query.locale),
    category: field('category'),
    tag: field('tag'),
    author: field('author'),
  }
  if (!process.env.PGDATABASE) {
    return { filters, page, categories: [], tags: [], authors: [], results: [], hasNext: false }
  }

  const db = database()
  const now = new Date()
  const [options, matches] = await Promise.all([
    publicFilters(db, now),
    searchArticles(db, now, filters, page),
  ])
  return { filters, page, ...options, ...matches }
})
