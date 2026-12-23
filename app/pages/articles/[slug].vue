<script setup lang="ts">
import type { Language } from '~/utils/reading'

defineProps<{ language: Language }>()
const slug = useRoute().params.slug
const { data: story, error } = await useFetch(`/api/articles/${encodeURIComponent(String(slug))}`)
if (!story.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: 'Article unavailable',
  })
}
useHead({ title: story.value.title + ' · Warkah', htmlAttrs: { lang: story.value.locale } })
</script>

<template>
  <main v-if="story">
    <NuxtLink to="/" class="back">← {{ language === 'ms' ? 'Laman utama' : 'Home' }}</NuxtLink>
    <article :lang="story.locale">
      <header>
        <h1>{{ story.title }}</h1>
        <p>
          {{ story.author }}
          <time v-if="story.publishAt" :datetime="story.publishAt">
            · {{ publicationDate(story.publishAt, story.locale) }}
          </time>
        </p>
      </header>
      <ArticleBody :html="story.html" />
    </article>
  </main>
</template>

<style scoped>
main {
  min-width: 0;
  padding-block: 1.5rem 4rem;
}
.back {
  color: var(--kc-brand);
  font: 600 0.9375rem var(--kc-font);
  text-underline-offset: 0.25em;
}
article {
  max-width: 50rem;
  margin: clamp(2rem, 5vw, 4rem) auto 0;
}
header {
  text-align: center;
  border-bottom: 1px solid var(--kc-edge);
  padding-bottom: 1.5rem;
}
h1 {
  font: 600 clamp(2.75rem, 6vw, 5.5rem) / 1.06 var(--kc-display);
  text-wrap: balance;
  letter-spacing: -0.04em;
  margin: 0;
  overflow-wrap: anywhere;
}
p {
  margin: 1.5rem 0 0;
  font: 600 1rem var(--kc-font);
  color: var(--kc-clay);
}
time {
  color: var(--kc-muted);
  font-weight: 400;
}
</style>
