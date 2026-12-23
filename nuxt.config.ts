import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  telemetry: false,
  css: ['@kaikid/kencana/css'],
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('kc-') } },
  vite: {
    $client: { build: { license: true } },
    // Keep Nuxt's context imports consistent across the server bundle.
    ssr: { noExternal: ['unctx'] },
  },
  hooks: {
    'build:manifest'(manifest) {
      // Keep Tiptap and its styles behind the visual editor button, even on direct studio visits.
      const studio = manifest['pages/studio.vue']
      if (studio?.dynamicImports) {
        studio.dynamicImports = studio.dynamicImports.filter(
          (source) => source !== 'components/studio/Visual.client.vue',
        )
      }
    },
    async 'nitro:build:public-assets'({ options }) {
      // Vite collects bundled code licenses. Kencana's embedded fonts have separate notices.
      const licenses = await readFile(
        join(options.buildDir, 'dist/client/.vite/license.md'),
        'utf8',
      )
      const fonts = await readFile(
        join(options.rootDir, 'node_modules/@kaikid/kencana/THIRD-PARTY-NOTICES.md'),
        'utf8',
      )
      await writeFile(
        join(options.output.publicDir, 'third-party-notices.txt'),
        licenses + '\n' + fonts,
      )
    },
  },
})
