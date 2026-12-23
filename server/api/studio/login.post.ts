export default defineEventHandler(async (event) => {
  const { password, email } = await studioInput(event, 4096)
  return signInEditor(event, password, email)
})
