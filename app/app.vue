<script setup lang="ts">
import { defineIcon, defineIconButton } from '@kaikid/kencana'

const options = { sameSite: 'lax' as const, maxAge: 60 * 60 * 24 * 365, path: '/' }
const locale = useCookie('warkah-language', options)
const appearance = useCookie('warkah-mode', options)
const prefs = computed(() => readingPreferences(locale.value, appearance.value))
const ms = computed(() => prefs.value.language === 'ms')
const route = useRoute()
const studio = computed(() => route.path.replace(/\/$/, '') === '/studio')
const { data: publication } = await useFetch('/api/settings', { key: 'publication-settings' })
const dark = computed(() => prefs.value.mode === 'purnama')

useHead(() => ({
  htmlAttrs: { lang: prefs.value.language },
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
}))
onMounted(() => {
  defineIcon()
  defineIconButton()
})
</script>

<template>
  <div class="kc-theme edition" data-kc-theme="kopi" :data-kc-mode="prefs.mode">
    <header v-if="!studio" class="masthead">
      <NuxtLink to="/" class="kc-title brand" lang="ms"
        >{{ publication?.title ?? 'Warkah' }}
        <bdi v-if="!publication || publication.title === 'Warkah'" dir="rtl" lang="ms-Arab"
          >ورقة</bdi
        ></NuxtLink
      >
      <nav :aria-label="ms ? 'Utama' : 'Main'">
        <NuxtLink to="/search">{{ ms ? 'Cari' : 'Search' }}</NuxtLink>
        <NuxtLink to="/saved">{{ ms ? 'Disimpan' : 'Saved' }}</NuxtLink>
        <NuxtLink to="/account">{{ ms ? 'Akaun' : 'Account' }}</NuxtLink>
      </nav>
      <div class="preferences">
        <div
          v-if="route.path === '/'"
          role="group"
          :aria-label="ms ? 'Bahasa bacaan' : 'Reading language'"
        >
          <button lang="en" :aria-pressed="prefs.language === 'en'" @click="locale = 'en'">
            English
          </button>
          <button lang="ms" :aria-pressed="prefs.language === 'ms'" @click="locale = 'ms'">
            Bahasa Melayu
          </button>
        </div>
        <kc-icon-button
          variant="ghost"
          :icon="dark ? 'sun' : 'moon'"
          :label="
            dark
              ? ms
                ? 'Tukar kepada mod cerah'
                : 'Switch to light mode'
              : ms
                ? 'Tukar kepada mod gelap'
                : 'Switch to dark mode'
          "
          @click="appearance = dark ? 'suria' : 'purnama'"
        />
      </div>
    </header>
    <NuxtPage :language="prefs.language" />
    <footer v-if="!studio">
      <NuxtLink to="/studio">{{ ms ? 'Studio penulisan' : 'Writing studio' }}</NuxtLink>
      <NuxtLink to="/admin">{{ ms ? 'Pentadbiran' : 'Admin' }}</NuxtLink>
      <a href="/manual.html" hreflang="en">{{
        ms ? 'Panduan pengguna (Inggeris)' : 'User manual'
      }}</a>
      <a href="/rss.xml">RSS</a>
      <span aria-hidden="true">W</span>
    </footer>
  </div>
</template>
<style>
body {
  margin: 0;
}
.edition :where(button, a, input, select, textarea, summary):focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .edition,
  .edition *,
  .edition *::before,
  .edition *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    transition: none !important;
  }
}
</style>
<style scoped>
.edition {
  min-height: 100svh;
  box-sizing: border-box;
  display: grid;
  grid-template-rows: auto 1fr auto;
  padding: 0 max(6vw, (100% - 1200px) / 2) 1.5rem;
}
.masthead,
.preferences,
.brand,
footer {
  display: flex;
  align-items: center;
}
.masthead {
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  padding-block: 1.35rem;
  border-bottom: 4px double var(--kc-ink);
}
.brand {
  overflow-wrap: anywhere;
  font-size: 2.8rem;
  text-decoration: none;
  gap: 1rem;
  color: var(--kc-brand);
}
.brand bdi {
  font-size: 0.64em;
  color: var(--kc-clay);
}
.preferences {
  gap: 1rem;
}
.preferences button {
  appearance: none;
  border: none;
  padding: 0.7rem 0.5rem;
  background: none;
  color: var(--kc-muted);
  font: 500 0.875rem var(--kc-font);
  cursor: pointer;
}
.preferences button[aria-pressed='true'] {
  font-weight: 700;
  text-decoration: underline 2px var(--kc-clay);
  text-underline-offset: 0.4em;
  color: var(--kc-ink);
}
.preferences button:focus-visible {
  outline: 2px solid var(--kc-focus);
}
kc-icon-button {
  min-width: 2.5rem;
}
footer {
  gap: 1rem;
  font: 600 1.375rem var(--kc-title);
  color: var(--kc-muted);
}
footer::before,
footer::after {
  content: '';
  height: 1px;
  flex: 1;
  background: var(--kc-edge);
}
nav {
  display: flex;
  gap: 1.25rem;
}
nav a {
  font: 600 0.9375rem/1.6 var(--kc-font);
  color: var(--kc-ink);
  text-decoration: none;
}
nav a:hover,
nav .router-link-active {
  text-decoration: underline;
  text-underline-offset: 0.35em;
}
footer a {
  color: var(--kc-muted);
  font: 500 0.875rem/1.4 var(--kc-font);
  text-underline-offset: 0.25em;
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 4px;
}
@media (max-width: 33rem) {
  nav {
    order: 3;
    width: 100%;
    justify-content: center;
    padding-block: 0.25rem;
  }
  footer {
    gap: 0.5rem;
    flex-wrap: wrap;
    justify-content: center;
  }
  footer::before,
  footer::after,
  footer span {
    display: none;
  }
  .masthead {
    justify-content: center;
    padding-block: 0.75rem;
  }
  .preferences {
    max-width: 100%;
    justify-content: center;
    gap: 0.5rem;
  }
  .preferences button {
    font-size: 0.8125rem;
  }
}
</style>
