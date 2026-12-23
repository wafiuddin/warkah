export default defineEventHandler(async (event) => {
  const viewer = await requireEditor(event)
  return editStory(viewer, await studioInput(event), 'unpublish')
})
