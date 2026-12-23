export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  const input = await studioInput(event)
  const action = String(input.action)
  if (
    !['submit', 'request', 'approve', 'schedule', 'cancel', 'publish', 'restore'].includes(action)
  ) {
    throw createError({ statusCode: 400, statusMessage: 'Unknown decision' })
  }
  return editStory(viewer, input, action)
})
