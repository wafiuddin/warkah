<script setup lang="ts">
const props = defineProps<{ language: 'en' | 'ms' }>()
const ms = computed(() => props.language === 'ms')
useHead(() => ({
  title: ms.value ? 'Artikel disimpan' : 'Saved stories',
  meta: [{ name: 'robots', content: 'noindex' }],
}))
const { data: stories, error, status } = await useFetch('/api/bookmarks', { server: false })
</script>
<template>
  <main>
    <h1>{{ ms ? 'Artikel disimpan' : 'Saved stories' }}</h1>
    <NuxtLink v-if="error" to="/account">{{
      ms ? 'Log masuk untuk melihat senarai anda.' : 'Sign in to see your reading list.'
    }}</NuxtLink>
    <p v-else-if="status === 'success' && !stories?.length">
      {{ ms ? 'Tiada artikel disimpan.' : 'You have no saved stories yet.' }}
    </p>
    <NuxtLink
      v-for="story in stories"
      :key="story.slug"
      :to="'/articles/' + story.slug"
      class="story"
      :lang="story.locale"
      >{{ story.title }}</NuxtLink
    >
  </main>
</template>
<style scoped>
main {
  width: min(100%, 48rem);
  margin: 2rem auto;
  overflow-wrap: anywhere;
}
h1 {
  font: 600 clamp(2.5rem, 6vw, 4.5rem) / 1.05 var(--kc-display);
}
a {
  color: var(--kc-brand);
}
.story {
  display: block;
  border-top: 1px solid var(--kc-line);
  padding: 1rem 0;
  font: 600 1.65rem var(--kc-display);
  text-underline-offset: 0.2em;
}
</style>
