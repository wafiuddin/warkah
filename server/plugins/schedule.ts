export default defineNitroPlugin((app) => {
  if (!process.env.PGDATABASE) return
  let running = false
  async function poll() {
    if (running) return
    running = true
    try {
      await publishDueStories()
    } catch {
      console.error('Could not publish scheduled stories. Retrying on the next poll.')
    } finally {
      running = false
    }
  }
  void poll()
  const timer = setInterval(poll, process.env.WARKAH_TEST_STUDIO === '1' ? 1000 : 30_000)
  timer.unref()
  app.hooks.hook('close', () => clearInterval(timer))
})
