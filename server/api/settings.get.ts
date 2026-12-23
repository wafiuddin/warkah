export default defineEventHandler(async () => {
  const { title, description, registrationOpen } = await publicationSettings()
  return { title, description, registrationOpen }
})
