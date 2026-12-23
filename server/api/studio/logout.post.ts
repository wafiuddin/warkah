export default defineEventHandler((event) => {
  signOutEditor(event)
  return { ok: true }
})
