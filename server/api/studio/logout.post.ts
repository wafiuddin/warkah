export default defineEventHandler(async (event) => {
  await signOutEditor(event)
  return { ok: true }
})
