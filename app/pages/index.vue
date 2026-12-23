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
useHead(() => ({
  title: text.value.kicker + ' · Warkah',
  meta: [{ name: 'description', content: text.value.intro }],
}))
const { data: stories } = await useFetch('/api/articles', {
  query: computed(() => ({ locale: props.language })),
})
</script>

<template>
  <main>
    <section v-if="stories?.length" class="latest">
      <h2 class="kicker">{{ language === 'ms' ? 'Terkini' : 'Latest stories' }}</h2>
      <NuxtLink
        v-for="story in stories"
        :key="story.slug"
        :to="'/articles/' + story.slug"
        class="headline"
      >
        <time v-if="story.publishAt" :datetime="story.publishAt">{{
          publicationDate(story.publishAt, language)
        }}</time>
        <span>{{ story.title }}</span>
        <span class="arrow" aria-hidden="true">↗</span>
      </NuxtLink>
    </section>
    <div class="letter">
      <article>
        <p class="kicker">{{ text.kicker }}</p>
        <h1>{{ text.title }}</h1>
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
.latest {
  padding-block: 2.25rem 0.5rem;
  border-bottom: 1px solid var(--kc-edge);
}
.latest h2 {
  margin-bottom: 0.75rem;
}
.headline {
  display: grid;
  grid-template-columns: minmax(8rem, 16%) 1fr auto;
  gap: 1rem;
  align-items: center;
  padding: 1rem 0;
  border-top: 1px solid var(--kc-edge);
  font: 600 clamp(1.75rem, 3.4vw, 3.5rem) / 1.1 var(--kc-display);
  letter-spacing: -0.025em;
  color: var(--kc-ink);
  text-decoration: none;
  overflow-wrap: anywhere;
}
.headline:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 4px;
}
.headline:hover,
.arrow {
  color: var(--kc-brand);
}
.arrow {
  font: 400 1.75rem var(--kc-font);
}
time {
  font: 500 0.9375rem var(--kc-font);
  letter-spacing: 0;
  color: var(--kc-muted);
}
@media (max-width: 38rem) {
  .headline {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0.375rem 1rem;
  }
  time {
    grid-column: 1/-1;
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
h1 {
  margin: 0.2em 0 0.3em;
  font: 600 clamp(3.35rem, 6.4vw, 6rem) / 1.05 var(--kc-display);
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
