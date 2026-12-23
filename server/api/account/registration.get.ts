export default defineEventHandler(async () => ({
  available: !!process.env.PGDATABASE,
  open: !!process.env.PGDATABASE && (await publicationSettings()).registrationOpen,
}))
