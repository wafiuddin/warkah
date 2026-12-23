import { and, count, desc, eq } from 'drizzle-orm'
import { users } from '../../db/accounts'
import { bookmarks, comments, reactions } from '../../db/community'

export default defineEventHandler(async (event) => {
  if (!process.env.PGDATABASE) {
    throw createError({ statusCode: 404, statusMessage: 'Article not found' })
  }
  const articleId = await publicArticleId(getRouterParam(event, 'slug'))
  const viewer = await getViewer(event)
  const db = database()
  const [threads, [likes], saved, liked] = await Promise.all([
    db
      .select({
        id: comments.id,
        name: users.name,
        text: comments.content,
        createdAt: comments.createdAt,
        userId: comments.userId,
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(eq(comments.articleId, articleId), eq(comments.status, 'visible')))
      .orderBy(desc(comments.createdAt))
      .limit(100),
    db.select({ total: count() }).from(reactions).where(eq(reactions.articleId, articleId)),
    viewer
      ? db
          .select()
          .from(bookmarks)
          .where(and(eq(bookmarks.articleId, articleId), eq(bookmarks.userId, viewer.id)))
      : [],
    viewer
      ? db
          .select()
          .from(reactions)
          .where(and(eq(reactions.articleId, articleId), eq(reactions.userId, viewer.id)))
      : [],
  ])
  return {
    signedIn: !!viewer,
    comments: threads.map(({ userId, ...comment }) => ({ ...comment, own: userId === viewer?.id })),
    likes: likes?.total ?? 0,
    saved: !!saved.length,
    liked: !!liked.length,
  }
})
