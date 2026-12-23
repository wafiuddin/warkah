export default defineEventHandler(async (event) => {
  const { password } = await studioInput(event)
  signInEditor(event, password)
  return { ok: true }
})
