<script setup lang="ts">
import type { Language } from '~/utils/reading'

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const slug = String(useRoute().params.slug)
const { data: story, error } = await useFetch(`/api/articles/${encodeURIComponent(slug)}`)
if (!story.value) {
  throw createError({
    statusCode: error.value?.statusCode ?? 404,
    statusMessage: 'Article unavailable',
  })
}

const { data: settings } = await useFetch('/api/settings')
const {
  title,
  description,
  canonical,
  shareUrl,
  socialImage,
  alt,
  author,
  publishAt,
  locale,
  translation,
  tags,
} = story.value
const publication = settings.value?.title || 'Warkah'
useHead({
  title: title + ' · ' + publication,
  htmlAttrs: { lang: locale },
  link: [
    { rel: 'canonical', href: canonical },
    {
      rel: 'alternate',
      href: '/rss.xml?locale=' + locale,
      type: 'application/rss+xml',
      title: 'RSS',
    },
    ...(translation
      ? [
          { rel: 'alternate' as const, hreflang: locale, href: canonical },
          { rel: 'alternate' as const, hreflang: translation.locale, href: translation.canonical },
        ]
      : []),
  ],
})
useSeoMeta({
  description,
  author,
  ogType: 'article',
  ogUrl: canonical,
  ogTitle: title,
  ogDescription: description,
  ogSiteName: publication,
  ogImage: socialImage,
  ogImageAlt: alt || undefined,
  ogLocale: locale === 'ms' ? 'ms_MY' : 'en_MY',
  articlePublishedTime: publishAt || undefined,
  articleSection: story.value.category,
  articleTag: tags.map(({ name }) => name),
  twitterCard: socialImage ? 'summary_large_image' : 'summary',
})

const sizeCookie = useCookie('warkah-text', { maxAge: 31_536_000, path: '/', sameSite: 'lax' })
const size = computed(() =>
  sizeCookie.value === 'large' ? 2 : sizeCookie.value === 'small' ? 0 : 1,
)
function resize(delta: number) {
  sizeCookie.value = ['small', 'normal', 'large'][size.value + delta]
}

const copied = ref(false)
const fallback = ref('')
const linkField = ref<HTMLInputElement>()
async function copyLink() {
  const link = shareUrl || location.origin + location.pathname
  copied.value = false
  fallback.value = ''
  try {
    await navigator.clipboard.writeText(link)
    copied.value = true
  } catch {
    fallback.value = link
    await nextTick()
    linkField.value?.focus()
    linkField.value?.select()
  }
}

const article = ref<HTMLElement>()
const progress = ref(0)
function updateProgress() {
  const bounds = article.value?.getBoundingClientRect()
  if (!bounds) return
  const distance = bounds.height - window.innerHeight
  const fraction = distance <= 0 ? 1 : -bounds.top / distance
  progress.value = Math.round(100 * Math.min(1, Math.max(0, fraction)))
}
let observer: ResizeObserver | undefined
onMounted(() => {
  window.addEventListener('scroll', updateProgress, { passive: true })
  window.addEventListener('resize', updateProgress)
  observer = new ResizeObserver(updateProgress)
  if (article.value) observer.observe(article.value)
  updateProgress()
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', updateProgress)
  window.removeEventListener('resize', updateProgress)
  observer?.disconnect()
})
</script>

<template>
  <main v-if="story" :lang="language">
    <progress
      :aria-label="ms ? 'Kemajuan bacaan' : 'Reading progress'"
      :value="progress"
      max="100"
    />
    <div class="nav">
      <NuxtLink to="/">← {{ ms ? 'Laman utama' : 'Home' }}</NuxtLink>
      <NuxtLink
        v-if="translation"
        :to="'/articles/' + translation.slug"
        :lang="translation.locale"
        :hreflang="translation.locale"
      >
        {{ translation.locale === 'en' ? 'Read in English' : 'Baca dalam Bahasa Melayu' }} →
      </NuxtLink>
    </div>
    <article ref="article" :lang="story.locale">
      <header>
        <NuxtLink
          class="category"
          :to="{ path: '/search', query: { category: story.categorySlug, locale: story.locale } }"
          >{{ story.category }}</NuxtLink
        >
        <h1>{{ story.title }}</h1>
        <div class="byline">
          <NuxtLink :to="'/authors/' + story.authorSlug">{{ story.author }}</NuxtLink>
          <time v-if="story.publishAt" :datetime="story.publishAt">
            {{ publicationDate(story.publishAt, story.locale) }}
          </time>
          <span>{{ story.minutes }} {{ story.locale === 'ms' ? 'minit bacaan' : 'min read' }}</span>
        </div>
      </header>
      <figure v-if="story.cover">
        <img :src="story.cover" :alt="story.alt || ''" fetchpriority="high" />
        <figcaption v-if="story.credit">{{ story.credit }}</figcaption>
      </figure>
      <div class="tools" :lang="language">
        <div class="controls" role="group" :aria-label="ms ? 'Saiz teks' : 'Text size'">
          <button
            class="kc-button kc-button--ghost"
            :disabled="size === 0"
            :aria-label="ms ? 'Kecilkan teks' : 'Decrease text size'"
            @click="resize(-1)"
          >
            A−
          </button>
          <button
            class="kc-button kc-button--ghost bigger"
            :disabled="size === 2"
            :aria-label="ms ? 'Besarkan teks' : 'Increase text size'"
            @click="resize(1)"
          >
            A+
          </button>
        </div>
        <button class="kc-button kc-button--ghost" @click="copyLink">
          <kc-icon name="copy" aria-hidden="true" />
          <span aria-live="polite">{{
            copied ? (ms ? 'Pautan disalin' : 'Link copied') : ms ? 'Salin pautan' : 'Copy link'
          }}</span>
        </button>
        <input
          v-if="fallback"
          ref="linkField"
          readonly
          :value="fallback"
          :aria-label="ms ? 'Pautan artikel' : 'Article link'"
          @focus="($event.target as HTMLInputElement).select()"
        />
      </div>
      <div class="body" :data-size="size">
        <ArticleBody :html="story.html" />
      </div>
      <nav v-if="tags.length" class="tags" :aria-label="ms ? 'Topik' : 'Topics'">
        <NuxtLink
          v-for="tag in tags"
          :key="tag.slug"
          :to="{ path: '/search', query: { tag: tag.slug, locale: story.locale } }"
          >{{ tag.name }}</NuxtLink
        >
      </nav>
    </article>
    <Participation :slug="story.slug" :language="language" />
    <section v-if="story.related.length">
      <h2>{{ ms ? 'Artikel berkaitan' : 'Related stories' }}</h2>
      <ReaderStoryList :stories="story.related" />
    </section>
  </main>
</template>

<style scoped>
main {
  min-width: 0;
  padding-block: 1.5rem 4rem;
  overflow-wrap: anywhere;
}
progress {
  position: fixed;
  z-index: 5;
  inset: 0 0 auto;
  width: 100%;
  height: 0.25rem;
  appearance: none;
  border: 0;
  color: var(--kc-brand);
  background: transparent;
}
progress::-webkit-progress-bar {
  background: transparent;
}
progress::-webkit-progress-value {
  background: var(--kc-brand);
}
progress::-moz-progress-bar {
  background: var(--kc-brand);
}
a {
  color: var(--kc-brand);
  font: 600 0.9375rem/1.5 var(--kc-font);
  text-underline-offset: 0.23em;
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 4px;
}
article,
section {
  max-width: 56rem;
  margin: clamp(2rem, 5vw, 4rem) auto 0;
}
header {
  text-align: center;
  padding-bottom: 1.5rem;
}
.category {
  color: var(--kc-clay);
  font: 700 0.8125rem/1.6 var(--kc-font);
  text-transform: uppercase;
  letter-spacing: 0.12em;
}
h1 {
  font: 600 clamp(2.75rem, 6vw, 5.5rem) / 1.06 var(--kc-display);
  text-wrap: balance;
  letter-spacing: -0.04em;
  margin: 0.25em 0;
}
h2 {
  font: 600 clamp(2rem, 4vw, 3rem) / 1.12 var(--kc-display);
  margin: 0 0 0.5em;
}
.nav,
.tools,
.byline,
.tags,
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}
.byline {
  justify-content: center;
  color: var(--kc-muted);
  font: 500 0.9375rem/1.5 var(--kc-font);
}
.nav,
.tools {
  justify-content: space-between;
}
figure {
  margin: 0 auto 1.5rem;
}
figure img {
  display: block;
  width: 100%;
  max-height: 72svh;
  object-fit: contain;
}
figcaption {
  font: 500 0.875rem/1.5 var(--kc-font);
  color: var(--kc-muted);
  text-align: end;
  margin-top: 0.5rem;
}
.tools,
.tags {
  max-width: 42rem;
  margin: auto;
  border-block: 1px solid var(--kc-edge);
  padding-block: 0.35rem;
}
.controls {
  gap: 0;
}
.bigger {
  font-size: 1.2rem;
}
input {
  width: 100%;
  box-sizing: border-box;
}
.tags {
  padding-block: 1rem;
  margin-top: 2rem;
}
.body[data-size='0'] :deep(.prose) {
  font-size: 1rem;
}
.body[data-size='2'] :deep(.prose) {
  font-size: 1.5rem;
}
</style>
