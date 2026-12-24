import { and, desc, eq, gt, inArray, lte, ne, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { articles, articleTags, authors, categories, tags } from './schema.ts'

// A scheduled story needs an explicit transition to published, even when overdue.
export function publishedBy(at: Date) {
  return and(eq(articles.status, 'published'), lte(articles.publishAt, at))
}

type Locale = 'en' | 'ms'
type Filters = {
  q?: string
  category?: string
  tag?: string
  author?: string
  locale?: Locale
}

// Expose only public metadata. A translation slug can point at an unpublished story.
const summary = {
  slug: articles.slug,
  title: articles.title,
  locale: articles.locale,
  publishAt: articles.publishAt,
  author: authors.name,
  authorSlug: authors.slug,
  category: categories.name,
  categorySlug: categories.slug,
  description: sql<string | null>`${articles.metadata}->>'description'`,
  cover: sql<string | null>`${articles.metadata}->>'cover'`,
  alt: sql<string | null>`${articles.metadata}->>'alt'`,
  credit: sql<string | null>`${articles.metadata}->>'credit'`,
}

function stories(db: NodePgDatabase) {
  return db
    .select(summary)
    .from(articles)
    .innerJoin(authors, eq(articles.authorId, authors.id))
    .innerJoin(categories, eq(articles.categoryId, categories.id))
}

const newest = [desc(articles.publishAt), articles.slug]

export function listPublicArticles(db: NodePgDatabase, at: Date, locale?: Locale) {
  return stories(db)
    .where(and(publishedBy(at), locale && eq(articles.locale, locale)))
    .orderBy(...newest)
    .limit(20)
}

export async function findPublicArticle(db: NodePgDatabase, slug: string, at: Date) {
  const [story] = await db
    .select({
      ...summary,
      body: articles.body,
      translationSlug: sql<string | null>`${articles.metadata}->>'translationSlug'`,
    })
    .from(articles)
    .innerJoin(authors, eq(articles.authorId, authors.id))
    .innerJoin(categories, eq(articles.categoryId, categories.id))
    .where(and(publishedBy(at), eq(articles.slug, slug)))
  if (!story) return

  const { translationSlug, ...article } = story
  const [topics, related, translations] = await Promise.all([
    db
      .select({ name: tags.name, slug: tags.slug })
      .from(tags)
      .innerJoin(articleTags, eq(articleTags.tagId, tags.id))
      .innerJoin(articles, eq(articleTags.articleId, articles.id))
      .where(and(publishedBy(at), eq(articles.slug, slug)))
      .orderBy(tags.name),
    stories(db)
      .where(
        and(
          publishedBy(at),
          ne(articles.slug, slug),
          eq(articles.locale, story.locale),
          eq(categories.slug, story.categorySlug),
        ),
      )
      .orderBy(...newest)
      .limit(3),
    translationSlug
      ? db
          .select({ slug: articles.slug, locale: articles.locale })
          .from(articles)
          .where(
            and(
              publishedBy(at),
              ne(articles.locale, story.locale),
              eq(articles.slug, translationSlug),
            ),
          )
      : [],
  ])
  return { ...article, tags: topics, related, translation: translations[0] ?? null }
}

export async function publicAuthor(db: NodePgDatabase, slug: string, at: Date) {
  const [author] = await db
    .select({ slug: authors.slug, name: authors.name, bio: authors.bio })
    .from(authors)
    .innerJoin(articles, eq(articles.authorId, authors.id))
    .where(and(publishedBy(at), eq(authors.slug, slug)))
    .limit(1)
  if (!author) return
  return { ...author, ...(await searchArticles(db, at, { author: slug }, 1)) }
}

// Facets are also public content. Never list unused, draft-only or future taxonomy.
export async function publicFilters(db: NodePgDatabase, at: Date, locale?: Locale) {
  const visible = and(publishedBy(at), locale && eq(articles.locale, locale))
  const [sections, topics, contributors] = await Promise.all([
    db
      .selectDistinct({ slug: categories.slug, name: categories.name })
      .from(categories)
      .innerJoin(articles, eq(articles.categoryId, categories.id))
      .where(visible)
      .orderBy(categories.name, categories.slug),
    db
      .selectDistinct({ slug: tags.slug, name: tags.name })
      .from(tags)
      .innerJoin(articleTags, eq(tags.id, articleTags.tagId))
      .innerJoin(articles, eq(articles.id, articleTags.articleId))
      .where(visible)
      .orderBy(tags.name, tags.slug),
    db
      .selectDistinct({ slug: authors.slug, name: authors.name })
      .from(authors)
      .innerJoin(articles, eq(articles.authorId, authors.id))
      .where(visible)
      .orderBy(authors.name, authors.slug),
  ])
  return { categories: sections, tags: topics, authors: contributors }
}

export async function frontPage(db: NodePgDatabase, at: Date, locale: Locale) {
  const visible = and(publishedBy(at), eq(articles.locale, locale))
  const [latest, featured, breaking, trending, filters] = await Promise.all([
    stories(db)
      .where(visible)
      .orderBy(...newest)
      .limit(8),
    stories(db)
      .where(and(visible, articles.featured))
      .orderBy(...newest)
      .limit(1),
    stories(db)
      .where(and(visible, articles.breaking))
      .orderBy(...newest)
      .limit(3),
    stories(db)
      .where(and(visible, gt(articles.views, 0)))
      .orderBy(desc(articles.views), ...newest)
      .limit(5),
    publicFilters(db, at, locale),
  ])
  const lead = featured[0] ?? latest[0]
  return {
    lead,
    latest: latest.filter((item) => item.slug !== lead?.slug).slice(0, 7),
    breaking,
    trending,
    categories: filters.categories,
    tags: filters.tags,
  }
}

// Preserve words split by inline formatting in both search and social previews.
const inlinePattern = '</?(a|b|code|del|em|i|ins|mark|s|small|span|strong|sub|sup|u)( [^>]*)?>'
const inlineTags = new RegExp(inlinePattern, 'g')

export function articleText(sanitizedHtml: string) {
  return sanitizedHtml
    .replace(inlineTags, '')
    .replace(/<[^>]+>/g, ' ')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchesText(q: string) {
  const inline = sql`regexp_replace(${articles.body}->>'html', ${inlinePattern}, '', 'g')`
  const prose = sql`regexp_replace(replace(${inline}, chr(160), ' '),
    '(<[^>]*>|[[:space:]])+', ' ', 'g')`
  // Decode the three text entities emitted by sanitize-html after removing markup.
  const decoded = sql`replace(replace(replace(${prose}, '&lt;', '<'), '&gt;', '>'), '&amp;', '&')`
  const title = sql`regexp_replace(replace(${articles.title}, chr(160), ' '), '[[:space:]]+', ' ', 'g')`
  const query = q.trim().replace(/\s+/g, ' ')
  return sql`(strpos(lower(${title}), lower(${query})) > 0 or
    strpos(lower(${decoded}), lower(${query})) > 0)`
}

export async function searchArticles(
  db: NodePgDatabase,
  at: Date,
  { q, category, author, tag, locale }: Filters,
  page: number,
) {
  const pageSize = 10
  const tagged = tag
    ? db
        .select({ id: articleTags.articleId })
        .from(articleTags)
        .innerJoin(tags, eq(tags.id, articleTags.tagId))
        .where(eq(tags.slug, tag))
    : undefined
  const results = await stories(db)
    .where(
      and(
        publishedBy(at),
        locale && eq(articles.locale, locale),
        author ? eq(authors.slug, author) : undefined,
        category ? eq(categories.slug, category) : undefined,
        tagged && inArray(articles.id, tagged),
        q ? matchesText(q) : undefined,
      ),
    )
    .orderBy(...newest)
    .limit(pageSize + 1)
    .offset((page - 1) * pageSize)
  return { results: results.slice(0, pageSize), hasNext: results.length > pageSize }
}

// A new single-editor installation has no contributors or sections yet.
export async function editorialDefaults(db: NodePgDatabase) {
  const author = { slug: 'editors', name: 'Warkah' }
  const category = { slug: 'journal', name: 'Journal' }
  await db.insert(authors).values(author).onConflictDoNothing()
  await db.insert(categories).values(category).onConflictDoNothing()
  const [defaults] = await db
    .select({ authorId: authors.id, categoryId: categories.id })
    .from(authors)
    .crossJoin(categories)
    .where(and(eq(authors.slug, author.slug), eq(categories.slug, category.slug)))
  if (!defaults) throw new Error('Missing editorial defaults')
  return defaults
}
