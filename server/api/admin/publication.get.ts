import { desc, eq, sql } from 'drizzle-orm'
import { activity, comments, dailyViews } from '../../db/community'
import { users } from '../../db/accounts'
import { articles, categories, tags, articleTags } from '../../db/schema'
import { publishedBy } from '../../db/articles'

export default defineEventHandler(async (event) => {
  const viewer = await requireEditor(event)
  const admin = viewer.role === 'administrator'
  const db = database()
  const live = publishedBy(new Date())
  const [stories, sections, topics, links, discussion, events, config, trend] = await Promise.all([
    db
      .select({
        id: articles.id,
        title: articles.title,
        slug: articles.slug,
        locale: articles.locale,
        featured: articles.featured,
        breaking: articles.breaking,
        views: articles.views,
        categoryId: articles.categoryId,
        live: sql<boolean>`coalesce(${live},false)`,
      })
      .from(articles)
      .orderBy(desc(articles.updatedAt), articles.id),
    db.select().from(categories).orderBy(categories.name),
    db.select().from(tags).orderBy(tags.name),
    db.select().from(articleTags),
    db
      .select({
        id: comments.id,
        text: comments.content,
        status: comments.status,
        name: users.name,
        title: articles.title,
      })
      .from(comments)
      .innerJoin(articles, eq(articles.id, comments.articleId))
      .innerJoin(users, eq(comments.userId, users.id))
      .orderBy(desc(sql`${comments.status} = 'reported'`), desc(comments.createdAt))
      .limit(200),
    admin
      ? db
          .select({
            actor: users.name,
            at: activity.createdAt,
            action: activity.action,
            subject: activity.subject,
          })
          .from(activity)
          .leftJoin(users, eq(users.id, activity.actorId))
          .orderBy(desc(activity.createdAt))
          .limit(100)
      : [],
    publicationSettings(),
    db.execute<{ day: string; views: string }>(sql`
      with days as (
        select (current_timestamp at time zone 'Asia/Kuala_Lumpur')::date - n as day
        from generate_series(0, 6) as offsets(n)
      )
      select to_char(days.day, 'YYYY-MM-DD') as day,
        coalesce(sum(${dailyViews.views}) filter (where ${live}), 0) as views
      from days
      left join ${dailyViews} on ${dailyViews.day} = days.day
      left join ${articles} on ${articles.id} = ${dailyViews.articleId}
      group by days.day
      order by days.day
    `),
  ])
  const byArticle = new Map<string, string[]>()
  for (const { articleId, tagId } of links) {
    const assigned = byArticle.get(articleId) ?? []
    assigned.push(tagId)
    byArticle.set(articleId, assigned)
  }
  return {
    admin,
    week: trend.rows.map(({ day, views }) => ({ day, views: Number(views) })),
    stories: stories.map((s) => ({ ...s, tags: byArticle.get(s.id) ?? [] })),
    sections,
    topics,
    discussion,
    events,
    config,
  }
})
