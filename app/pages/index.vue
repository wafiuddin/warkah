<script setup lang="ts">
import type { Language } from '~/utils/reading'
const props = defineProps<{ language: Language }>()
const letter = {
  en: {
    kicker: 'A letter from the editors',
    title: 'Dear reader,',
    intro: 'What does a town sound like before the shutters go up?',
    body: 'On a quiet street, a baker is already on her third tray. Across the river, a ferryman unties the first boat of the day. By the time we open the paper, so much has happened.',
    closing:
      'We started Warkah to tell stories like theirs, in English and Bahasa Melayu. Thank you for being here from the first page.',
    signed: 'The editors',
  },
  ms: {
    kicker: 'Warkah daripada sidang pengarang',
    title: 'Buat pembaca,',
    intro: 'Apakah bunyi sebuah pekan sebelum kedai mula dibuka?',
    body: 'Di sebatang jalan yang sunyi, seorang pembuat roti sudah mengeluarkan dulang ketiga dari ketuhar. Di seberang sungai, seorang penambang membuka tambatan perahu. Banyak yang sudah berlaku sebelum kita sempat menyelak akhbar.',
    closing:
      'Kami memulakan Warkah untuk menceritakan kisah mereka dalam Bahasa Melayu dan bahasa Inggeris. Terima kasih kerana bersama kami sejak halaman pertama.',
    signed: 'Sidang pengarang',
  },
}

const text = computed(() => letter[props.language])
const ms = computed(() => props.language === 'ms')
const { data: settings } = await useFetch('/api/settings')
const {
  data: front,
  error,
  pending,
} = await useFetch('/api/search/front', {
  query: computed(() => ({ locale: props.language })),
})
// Nuxt keeps the previous response while the next edition is loading.
const lead = computed(() =>
  front.value?.lead?.locale === props.language ? front.value.lead : undefined,
)
useHead(() => ({
  title: settings.value?.title || 'Warkah',
  meta: [
    { name: 'description', content: settings.value?.description || text.value.intro },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: settings.value?.title || 'Warkah' },
    { property: 'og:url', content: front.value?.canonical },
  ],
  link: [
    { rel: 'canonical', href: front.value?.canonical },
    { rel: 'alternate', type: 'application/rss+xml', href: '/rss.xml', title: 'RSS' },
  ],
}))
</script>

<template>
  <main>
    <p v-if="error" role="alert">
      {{ ms ? 'Berita tidak dapat dimuatkan.' : 'Stories could not be loaded.' }}
    </p>
    <p v-else-if="pending" role="status">{{ ms ? 'Memuatkan berita…' : 'Loading stories…' }}</p>
    <template v-else-if="front && lead">
      <nav class="sections" :aria-label="ms ? 'Kategori' : 'Categories'">
        <NuxtLink
          v-for="topic in front.categories"
          :key="topic.slug"
          :to="{ path: '/search', query: { category: topic.slug, locale: language } }"
        >
          {{ topic.name }}
        </NuxtLink>
      </nav>
      <section v-if="front.breaking.length" class="breaking">
        <h2 class="kicker">{{ ms ? 'Berita tergempar' : 'Breaking news' }}</h2>
        <NuxtLink v-for="story in front.breaking" :key="story.slug" :to="'/articles/' + story.slug">
          {{ story.title }}
        </NuxtLink>
      </section>
      <section class="lead" :class="{ illustrated: lead.cover }">
        <div>
          <p class="kicker">
            {{ lead.category }} ·
            <time v-if="lead.publishAt" :datetime="lead.publishAt">{{
              publicationDate(lead.publishAt, language)
            }}</time>
          </p>
          <h1>
            <NuxtLink :to="'/articles/' + lead.slug">{{ lead.title }}</NuxtLink>
          </h1>
          <p v-if="lead.description" class="intro">{{ lead.description }}</p>
          <NuxtLink class="author" :to="'/authors/' + lead.authorSlug">{{ lead.author }}</NuxtLink>
        </div>
        <figure v-if="lead.cover">
          <img :src="lead.cover" :alt="lead.alt || ''" fetchpriority="high" />
          <figcaption v-if="lead.credit">{{ lead.credit }}</figcaption>
        </figure>
      </section>
      <div class="digest" :class="{ split: front.trending.length || front.tags.length }">
        <section>
          <h2 v-if="front.latest.length" class="kicker">{{ ms ? 'Terkini' : 'Latest stories' }}</h2>
          <ReaderStoryList :stories="front.latest" />
          <NuxtLink class="browse" :to="{ path: '/search', query: { locale: language } }">
            {{ ms ? 'Semua artikel' : 'Browse all stories' }}
            <kc-icon name="arrow-right" aria-hidden="true" />
          </NuxtLink>
        </section>
        <aside v-if="front.trending.length || front.tags.length">
          <section v-if="front.trending.length">
            <h2 class="kicker">{{ ms ? 'Paling dibaca' : 'Trending' }}</h2>
            <ol>
              <li v-for="story in front.trending" :key="story.slug">
                <NuxtLink :to="'/articles/' + story.slug">{{ story.title }}</NuxtLink>
              </li>
            </ol>
          </section>
          <section v-if="front.tags.length">
            <h2 class="kicker">{{ ms ? 'Topik' : 'Topics' }}</h2>
            <div class="topics">
              <NuxtLink
                v-for="tag in front.tags"
                :key="tag.slug"
                :to="{ path: '/search', query: { tag: tag.slug, locale: language } }"
                >{{ tag.name }}</NuxtLink
              >
            </div>
          </section>
        </aside>
      </div>
    </template>
    <div class="letter">
      <article>
        <p class="kicker">{{ text.kicker }}</p>
        <component :is="lead ? 'h2' : 'h1'" class="salutation">{{ text.title }}</component>
        <p class="intro">{{ text.intro }}</p>
        <p>{{ text.body }}</p>
        <p>{{ text.closing }}</p>
        <p class="signature"><kc-icon name="songket" size="20" />{{ text.signed }}</p>
      </article>
      <img class="stamp" src="/river.svg" alt="" width="460" height="510" />
    </div>
  </main>
</template>
<style scoped>
main {
  display: grid;
  align-content: center;
  min-width: 0;
}

main > * {
  min-width: 0;
  overflow-wrap: anywhere;
}
a {
  color: inherit;
  text-decoration: none;
}
a:hover {
  color: var(--kc-brand);
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.16em;
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 4px;
}
.sections,
.breaking,
.topics,
.browse {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.5rem;
  font: 600 0.9375rem/1.45 var(--kc-font);
}
.sections {
  justify-content: center;
  padding: 0.8rem 0;
  border-bottom: 1px solid var(--kc-edge);
}
.breaking {
  background: var(--kc-tint);
  padding: 0.85rem;
}
.lead {
  padding-block: clamp(1.75rem, 4vw, 3rem);
  display: grid;
  gap: 4%;
  align-items: center;
  text-align: center;
}
.lead > div {
  max-width: 55rem;
  margin: auto;
}
.illustrated {
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  text-align: start;
}
.author {
  font: 600 1rem/1.5 var(--kc-font);
  color: var(--kc-brand);
}
figure {
  margin: 0;
}
figure img {
  display: block;
  width: 100%;
  aspect-ratio: 3/2;
  object-fit: cover;
}
figcaption {
  text-align: end;
  padding-top: 0.4rem;
  font: 500 0.875rem/1.5 var(--kc-font);
  color: var(--kc-muted);
}
.digest {
  border-block: 4px double var(--kc-ink);
  padding: 1.5rem 0;
  display: grid;
  gap: clamp(1rem, 3vw, 3rem);
  align-items: start;
}
.digest section,
.digest aside {
  min-width: 0;
}
.split {
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
}
.digest .kicker {
  margin-bottom: 0.75rem;
}
.browse {
  display: inline-flex;
  gap: 0.5rem;
  color: var(--kc-brand);
  padding: 0.5rem 0;
}
aside {
  padding-inline-start: clamp(1rem, 3vw, 3rem);
  border-inline-start: 1px solid var(--kc-edge);
}
ol {
  margin: 0 0 1.75rem;
  padding-inline-start: 2.5rem;
  list-style: decimal-leading-zero;
}
li {
  font: 600 1.55rem/1.15 var(--kc-display);
  padding: 0.65rem 0;
}
li::marker {
  color: var(--kc-clay);
  font-variant-numeric: tabular-nums;
}
.topics {
  gap: 0.5rem;
}
.topics a {
  border: 1px solid var(--kc-edge);
  padding: 0.4rem 0.75rem;
  border-radius: 1.25rem;
}
@media (max-width: 48rem) {
  .illustrated,
  .split {
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem;
  }
  aside {
    padding-inline-start: 0;
    border-inline-start: 0;
  }
  .sections {
    gap: 0.5rem 1rem;
  }
}
.letter {
  display: grid;
  grid-template-columns: minmax(0, 1.14fr) minmax(0, 1fr);
  align-items: center;
  gap: 6%;
  padding: clamp(3rem, 6vw, 6rem) 2%;
}
article {
  max-width: 35rem;
}
.kicker {
  margin: 0;
  color: var(--kc-clay);
  font: 700 0.75rem/1.6 var(--kc-font);
  text-transform: uppercase;
  letter-spacing: 0.15em;
}
h1,
.salutation {
  margin: 0.2em 0 0.3em;
  font: 600 clamp(2.75rem, 6.4vw, 5.5rem) / 1.05 var(--kc-display);
  letter-spacing: -0.045em;
  text-wrap: balance;
}
p {
  font:
    400 1.125rem/1.75 Georgia,
    serif;
  margin: 0 0 1em;
}
.intro {
  text-wrap: balance;
  font:
    italic 1.3rem/1.5 Georgia,
    serif;
  color: var(--kc-muted);
}
.signature {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin: 1.7rem 0 0;
  color: var(--kc-gold-ink);
  font: 600 1.55rem/1.2 var(--kc-title);
}
.stamp {
  width: 100%;
  height: auto;
  max-width: 30rem;
  justify-self: center;
}
@media (max-width: 48rem) {
  .letter {
    grid-template-columns: 1fr;
    gap: 2rem;
    padding: 2.25rem 0;
  }
  article {
    margin: auto;
  }
  .stamp {
    max-width: 20rem;
  }
}
@media (max-width: 33rem) {
  p {
    font-size: 1.0625rem;
  }
}
</style>
