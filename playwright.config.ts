import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4377'

export default defineConfig({
  testDir: 'tests/e2e',
  workers: process.env.WARKAH_TEST_STUDIO === '1' ? 1 : undefined,
  use: { baseURL },
  webServer: {
    command: 'node .output/server/index.mjs',
    env: { NITRO_HOST: '127.0.0.1', NITRO_PORT: '4377' },
    url: baseURL,
  },
})
