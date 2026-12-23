import { listPublicArticles } from '../../db/articles'

export default defineEventHandler(async (event) => {
  if (!process.env.PGDATABASE) return []
  const { locale } = getQuery(event)
  if (locale !== undefined && locale !== 'en' && locale !== 'ms') {
    throw createError({ statusCode: 400, statusMessage: 'Unsupported language' })
  }
  return listPublicArticles(database(), new Date(), locale)
})
