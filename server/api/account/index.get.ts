export default defineEventHandler(async (event) => {
  const viewer = await getViewer(event)
  // H3 would otherwise convert null into an empty 204 response.
  if (!viewer) await send(event, 'null', 'application/json')
  return viewer
})
