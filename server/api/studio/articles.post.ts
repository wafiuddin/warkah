export default defineEventHandler(async (event) => {
  const viewer = await requireStudio(event)
  return editStory(viewer, await studioInput(event), 'save')
})
