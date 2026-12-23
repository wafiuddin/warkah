<script setup lang="ts">
import type { Language } from '~/utils/reading'

type Story = {
  slug: string
  locale: Language
  title: string
  author: string
  category: string
  publishAt: string | null
  cover: string | null
  alt: string | null
}
defineProps<{ stories: Story[] }>()
</script>

<template>
  <ul>
    <li v-for="story in stories" :key="story.slug">
      <NuxtLink :to="'/articles/' + story.slug" :lang="story.locale">
        <div>
          <div class="meta">
            <b>{{ story.category }}</b>
            <time v-if="story.publishAt" :datetime="story.publishAt">
              {{ publicationDate(story.publishAt, story.locale) }}
            </time>
          </div>
          <span>{{ story.title }}</span>
          <small>{{ story.author }}</small>
        </div>
        <img v-if="story.cover" :src="story.cover" :alt="story.alt || ''" loading="lazy" />
        <kc-icon v-else name="arrow-up-right" size="22" aria-hidden="true" />
      </NuxtLink>
    </li>
  </ul>
</template>

<style scoped>
ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
a {
  display: flex;
  gap: clamp(0.75rem, 2vw, 2rem);
  align-items: center;
  justify-content: space-between;
  padding-block: 1.15rem;
  border-top: 1px solid var(--kc-edge);
  text-decoration: none;
  color: var(--kc-ink);
  overflow-wrap: anywhere;
}
a:hover,
kc-icon {
  color: var(--kc-brand);
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 3px;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  align-items: baseline;
}
small,
time {
  font: 500 0.875rem/1.5 var(--kc-font);
  color: var(--kc-muted);
}
b {
  color: var(--kc-clay);
  font: 700 0.75rem/1.5 var(--kc-font);
  letter-spacing: 0.09em;
  text-transform: uppercase;
}
span {
  display: block;
  font: 600 clamp(1.65rem, 3vw, 2.5rem) / 1.1 var(--kc-display);
  letter-spacing: -0.025em;
  margin-block: 0.2em;
}
img {
  width: min(25%, 10rem);
  aspect-ratio: 4/3;
  object-fit: cover;
  flex: none;
}
</style>
