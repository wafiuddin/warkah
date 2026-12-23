<script setup lang="ts">
import type { Language } from '~/utils/reading'

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const slug = String(useRoute().params.slug)
const { data: author, error } = await useFetch(`/api/authors/${encodeURIComponent(slug)}`)
if (!author.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: 'Author unavailable',
  })
}

const { data: settings } = await useFetch('/api/settings')
useHead({
  title: author.value.name + ' · ' + (settings.value?.title || 'Warkah'),
  link: [{ rel: 'canonical', href: author.value.canonical }],
})
useSeoMeta({
  description: author.value.bio || author.value.name,
  ogTitle: author.value.name,
  ogType: 'profile',
  ogUrl: author.value.canonical,
})
</script>

<template>
  <main v-if="author">
    <header>
      <small>{{ ms ? 'Penulis' : 'Contributor' }}</small>
      <h1>{{ author.name }}</h1>
      <p v-if="author.bio">{{ author.bio }}</p>
    </header>
    <h2>{{ ms ? 'Artikel terkini' : 'Recent stories' }}</h2>
    <ReaderStoryList :stories="author.results" />
    <NuxtLink v-if="author.hasNext" :to="{ path: '/search', query: { author: author.slug } }"
      >{{ ms ? 'Semua artikel' : 'All stories' }} →</NuxtLink
    >
  </main>
</template>

<style scoped>
main {
  max-width: 56rem;
  width: 100%;
  min-width: 0;
  margin: auto;
  padding-block: clamp(2rem, 6vw, 5rem);
  overflow-wrap: anywhere;
}
header {
  margin-bottom: 3rem;
}
small,
h2 {
  color: var(--kc-clay);
  font: 700 0.8125rem/1.5 var(--kc-font);
  text-transform: uppercase;
  letter-spacing: 0.125em;
}
h1 {
  font: 600 clamp(2.75rem, 6vw, 5rem) / 1.1 var(--kc-display);
  letter-spacing: -0.04em;
  margin: 0.2em 0 0.3em;
}
p {
  margin: 0;
  font:
    400 1.125rem/1.7 Georgia,
    serif;
  max-width: 42rem;
  white-space: pre-line;
}
a {
  color: var(--kc-brand);
  font-weight: 600;
  text-underline-offset: 0.2em;
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 3px;
}
</style>
