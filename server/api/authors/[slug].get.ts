import { publicAuthor } from '../../db/articles'
import { publicUrl } from '../../lib/publication'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  const author =
    process.env.PGDATABASE && slug ? await publicAuthor(database(), slug, new Date()) : undefined
  if (!author) throw createError({ statusCode: 404, statusMessage: 'Author not found' })
  return { ...author, canonical: publicUrl('/authors/' + encodeURIComponent(author.slug)) }
})
