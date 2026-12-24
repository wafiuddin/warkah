import { and, eq, lte } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { articleRevisions, type ArticleCopy } from '../db/editorial'
import { articles } from '../db/schema'
import { activity } from '../db/community'
import { editorialDefaults } from '../db/articles'
import { articleImageUrls, hasArticleContent, sanitizeArticleHtml } from '../lib/article-html'

type Viewer = Awaited<ReturnType<typeof requireStudio>>
type Article = typeof articles.$inferSelect
type Revision = typeof articleRevisions.$inferSelect
type State = Revision['state']
type Input = Record<string, unknown>

export const latestCopy = and(
  eq(articleRevisions.articleId, articles.id),
  eq(articleRevisions.version, articles.version),
)

export function studioScope(viewer: Viewer) {
  return viewer.role === 'writer' ? eq(articles.ownerId, viewer.id) : undefined
}

function copyOf({ title, slug, locale, body, metadata }: Article): ArticleCopy {
  return { title, slug, locale, body, metadata }
}

export function workingArticle(row: Article, revision: Revision | null) {
  const { body, ...copy } = revision?.copy ?? copyOf(row)
  return {
    ...copy,
    html: body.html,
    id: row.id,
    version: row.version,
    status: row.status,
    state: revision?.state ?? row.status,
    liveSlug: row.status === 'published' ? row.slug : null,
    scheduledAt: revision?.scheduledAt ?? (row.status === 'scheduled' ? row.publishAt : null),
    note: revision?.note ?? '',
    views: row.views,
  }
}

function invalid(statusMessage: string): never {
  throw createError({ statusCode: 400, statusMessage })
}

function textField(value: unknown, max: number) {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > max || value.includes('\0'))
    invalid('Invalid text field')
  return value.trim()
}

const slugFormat = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

async function validateCopy(tx: NodePgDatabase, input: Input, viewer: Viewer) {
  const { locale } = input
  const title = textField(input.title, 180)
  const slug = textField(input.slug, 120)
  if (
    !title ||
    !slugFormat.test(slug) ||
    (locale !== 'en' && locale !== 'ms') ||
    typeof input.html !== 'string'
  ) {
    invalid('Check the article fields')
  }
  const html = sanitizeArticleHtml(textField(input.html, 100_000))
  if (html.length > 100_000) invalid('Article exceeds 100,000 characters')
  const meta = input.metadata as Input | undefined
  if (meta !== undefined && (!meta || typeof meta !== 'object' || Array.isArray(meta)))
    invalid('Invalid metadata')
  const metadata = {
    description: textField(meta?.description, 300),
    cover: textField(meta?.cover, 2000),
    alt: textField(meta?.alt, 300),
    credit: textField(meta?.credit, 200),
    translationSlug: textField(meta?.translationSlug, 120),
  }
  if (
    metadata.translationSlug &&
    (!slugFormat.test(metadata.translationSlug) || metadata.translationSlug === slug)
  )
    invalid('Choose a different translated slug')
  const images = new Set(articleImageUrls(html))
  if (metadata.cover) {
    if (!metadata.alt || !/^\/api\/images\/[a-f\d-]{36}$/.test(metadata.cover))
      invalid('Select a library cover and add alt text')
    images.add(metadata.cover)
  }
  if (images.size > 60) invalid('Too many images')
  for (const url of images) await checkMedia(url, viewer, tx)
  return {
    title,
    slug,
    locale,
    metadata,
    body: { type: 'html', html, images: [...images] },
  } satisfies ArticleCopy
}

// Updates take a new version even when only the workflow state changes. The caller
// locks the article row, so competing decisions cannot operate on the same version.
async function advance(
  tx: NodePgDatabase,
  row: Article | undefined,
  copy: ArticleCopy,
  state: State,
  action: string,
  actor: Pick<Viewer, 'id' | 'name' | 'authorId'>,
  note = '',
  scheduledAt: Date | null = null,
  at = new Date(),
) {
  const publishing = state === 'published'
  const keepLive = row?.status === 'published' && !publishing && action !== 'unpublish'
  const status = publishing ? 'published' : state === 'scheduled' ? 'scheduled' : 'draft'
  const publishAt = publishing ? (row?.status === 'published' ? row.publishAt : at) : scheduledAt
  const version = (row?.version ?? 0) + 1
  const [saved] = row
    ? await tx
        .update(articles)
        .set(keepLive ? { version } : { ...copy, status, publishAt, version })
        .where(and(eq(articles.id, row.id), eq(articles.version, row.version)))
        .returning()
    : await tx
        .insert(articles)
        .values({
          ...copy,
          status,
          publishAt,
          version,
          ownerId: actor.id,
          ...(await editorialDefaults(tx)),
          ...(actor.authorId ? { authorId: actor.authorId } : {}),
        })
        .returning()
  if (!saved) throw articleConflict()
  const [snapshot] = await tx
    .insert(articleRevisions)
    .values({
      articleId: saved.id,
      version,
      state,
      action,
      copy,
      scheduledAt,
      actorId: actor.id,
      actorName: actor.name,
      note,
    })
    .returning()
  if (!snapshot) throw articleConflict()
  await tx.insert(activity).values({
    actorId: actor.id === 'system' ? null : actor.id,
    action: 'article.' + action,
    subject: saved.id,
  })
  return workingArticle(saved, snapshot)
}

async function change(tx: NodePgDatabase, viewer: Viewer, input: Input, action: string) {
  const writer = viewer.role === 'writer'
  const saving = action === 'save'
  if (
    writer &&
    ((!saving && !['submit', 'restore'].includes(action)) ||
      (saving && input.status === 'published'))
  ) {
    throw createError({ statusCode: 403, statusMessage: 'An editor must make this decision' })
  }
  let row: Article | undefined
  let revision: Revision | undefined
  if (!saving || input.id !== undefined) {
    currentArticle(input)
    ;[row] = await tx
      .select()
      .from(articles)
      .where(and(eq(articles.id, String(input.id)), studioScope(viewer)))
      .for('update')
    if (!row) throw createError({ statusCode: 404, statusMessage: 'Article not found' })
    if (row.version !== input.version) throw articleConflict()
    ;[revision] = await tx
      .select()
      .from(articleRevisions)
      .where(and(eq(articleRevisions.articleId, row.id), eq(articleRevisions.version, row.version)))
    if (!revision) {
      // Existing installations can have articles that predate revision history.
      await tx.insert(articleRevisions).values({
        articleId: row.id,
        version: row.version,
        copy: copyOf(row),
        state: row.status,
        actorId: 'system',
        actorName: 'Warkah',
        action: 'import',
      })
    }
  }
  const state = revision?.state ?? row?.status ?? 'draft'
  if (state === 'scheduled' && action !== 'cancel' && action !== 'unpublish')
    invalid('Cancel the schedule first')
  if (writer && ['submitted', 'approved'].includes(state)) invalid('Awaiting an editor decision')

  if (saving) {
    const target = input.status
    if (target !== 'draft' && target !== 'submitted' && target !== 'published')
      invalid('Invalid article state')
    const copy = await validateCopy(tx, input, viewer)
    if (target !== 'draft' && !hasArticleContent(copy.body.html)) invalid('Write the article first')
    if (target === 'published' && state === 'submitted')
      invalid('Approve the submitted revision first')
    const verb =
      target === 'published'
        ? 'publish'
        : target === 'submitted'
          ? 'submit'
          : input.autosave === true
            ? 'autosave'
            : 'save'
    return advance(tx, row, copy, target, verb, viewer)
  }

  if (!row) throw articleConflict()
  const copy = revision?.copy ?? copyOf(row)
  const note = textField(input.note, 1000)
  if (action === 'unpublish' && row.status === 'published') {
    // A missing image or an invalid pending slug cannot block withdrawal.
    return advance(tx, row, copyOf(row), 'draft', action, viewer)
  }
  if (action === 'cancel' && state === 'scheduled')
    return advance(tx, row, copy, 'draft', action, viewer)
  if (action === 'restore') {
    if (!Number.isSafeInteger(input.revision) || Number(input.revision) < 1)
      invalid('Invalid revision')
    const [past] = await tx
      .select()
      .from(articleRevisions)
      .where(
        and(
          eq(articleRevisions.articleId, row.id),
          eq(articleRevisions.version, Number(input.revision)),
        ),
      )
    if (!past) invalid('Revision not found')
    return advance(tx, row, past.copy, 'draft', action, viewer, 'v' + past.version)
  }
  if (action === 'request' && (state === 'submitted' || state === 'approved')) {
    if (!note) invalid('Explain the requested changes')
    return advance(tx, row, copy, 'changes', action, viewer, note)
  }
  if (!hasArticleContent(copy.body.html)) invalid('Write the article first')
  if (action === 'submit' && (state === 'draft' || state === 'changes')) {
    return advance(tx, row, copy, 'submitted', action, viewer, note)
  }
  if (action === 'approve' && state === 'submitted') {
    return advance(tx, row, copy, 'approved', action, viewer, note)
  }
  if (state !== 'approved') invalid('Review and approve the current revision first')
  for (const url of copy.body.images) await checkMedia(url, viewer, tx)
  if (action === 'publish') return advance(tx, row, copy, 'published', action, viewer)
  if (action === 'schedule') {
    const value = textField(input.scheduledAt, 40)
    const when = new Date(value)
    if (!/(Z|[+-]\d\d:\d\d)$/.test(value) || !(when.getTime() > Date.now()))
      invalid('Set a future date with a time zone')
    if (row.slug !== copy.slug) invalid('Keep the current slug when scheduling an update')
    return advance(tx, row, copy, 'scheduled', action, viewer, note, when)
  }
  invalid('Unknown decision')
}

export async function editStory(viewer: Viewer, input: Input, action: string) {
  try {
    return await database().transaction((tx) => change(tx, viewer, input, action))
  } catch (error) {
    if (error instanceof Error && (error.cause as { code?: string })?.code === '23505') {
      throw createError({ statusCode: 409, statusMessage: 'Choose a different slug' })
    }
    throw error
  }
}

export async function publishDueStories() {
  const at = new Date()
  await database().transaction(async (tx) => {
    const due = await tx
      .select({ row: articles, revision: articleRevisions })
      .from(articles)
      // A legacy status or an older schedule alone is not a publication decision.
      .innerJoin(articleRevisions, latestCopy)
      .where(and(eq(articleRevisions.state, 'scheduled'), lte(articleRevisions.scheduledAt, at)))
      .orderBy(articles.id)
      .limit(50)
      .for('update', { of: articles, skipLocked: true })
    for (const { row, revision } of due) {
      await advance(
        tx,
        row,
        revision.copy,
        'published',
        'scheduled-publication',
        { id: 'system', name: 'Warkah', authorId: null },
        '',
        null,
        revision.scheduledAt ?? at,
      )
    }
  })
}
