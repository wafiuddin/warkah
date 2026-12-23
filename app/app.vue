<script setup lang="ts">
import { defineIcon, defineIconButton } from '@kaikid/kencana'

const letter = {
  en: {
    kicker: 'A letter from the editors',
    title: 'Dear reader,',
    intro: 'What does a town sound like before the shutters go up?',
    body: 'On a quiet street, a baker is already on her third tray. Across the river, a ferryman unties the first boat of the day. By the time we open the paper, so much has happened.',
    closing:
      'We started Warkah to tell stories like theirs, in English and Bahasa Melayu. Thank you for being here from the first page.',
    signed: 'The editors',
    language: 'Reading language',
    dark: 'Switch to dark mode',
    light: 'Switch to light mode',
  },
  ms: {
    kicker: 'Warkah daripada sidang pengarang',
    title: 'Buat pembaca,',
    intro: 'Apakah bunyi sebuah pekan sebelum kedai mula dibuka?',
    body: 'Di sebatang jalan yang sunyi, seorang pembuat roti sudah mengeluarkan dulang ketiga dari ketuhar. Di seberang sungai, seorang penambang membuka tambatan perahu. Banyak yang sudah berlaku sebelum kita sempat menyelak akhbar.',
    closing:
      'Kami memulakan Warkah untuk menceritakan kisah mereka dalam Bahasa Melayu dan bahasa Inggeris. Terima kasih kerana bersama kami sejak halaman pertama.',
    signed: 'Sidang pengarang',
    language: 'Bahasa bacaan',
    dark: 'Tukar kepada mod gelap',
    light: 'Tukar kepada mod cerah',
  },
}

const options = { sameSite: 'lax' as const, maxAge: 60 * 60 * 24 * 365, path: '/' }
const locale = useCookie('warkah-language', options)
const appearance = useCookie('warkah-mode', options)
const prefs = computed(() => readingPreferences(locale.value, appearance.value))
const text = computed(() => letter[prefs.value.language])
const dark = computed(() => prefs.value.mode === 'purnama')

useHead(() => ({
  htmlAttrs: { lang: prefs.value.language },
  title: text.value.kicker + ' · Warkah',
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
  meta: [{ name: 'description', content: text.value.intro }],
}))

onMounted(() => {
  defineIcon()
  defineIconButton()
})
</script>

<template>
  <div class="kc-theme edition" data-kc-theme="kopi" :data-kc-mode="prefs.mode">
    <header class="masthead">
      <div class="kc-title brand" lang="ms">Warkah <bdi dir="rtl" lang="ms-Arab">ورقة</bdi></div>
      <div class="preferences">
        <div role="group" :aria-label="text.language">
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
          :label="dark ? text.light : text.dark"
          @click="appearance = dark ? 'suria' : 'purnama'"
        />
      </div>
    </header>
    <main>
      <article>
        <p class="kicker">{{ text.kicker }}</p>
        <h1>{{ text.title }}</h1>
        <p class="intro">{{ text.intro }}</p>
        <p>{{ text.body }}</p>
        <p>{{ text.closing }}</p>
        <p class="signature"><kc-icon name="songket" size="20" />{{ text.signed }}</p>
      </article>
      <img class="stamp" src="/river.svg" alt="" width="460" height="510" />
    </main>
    <footer aria-hidden="true"><span>W</span></footer>
  </div>
</template>

<style>
body {
  margin: 0;
}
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
.signature,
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
  font-size: 2.8rem;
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
main {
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
@media (max-width: 48rem) {
  main {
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
  .masthead {
    justify-content: center;
    padding-block: 0.75rem;
  }
  .preferences {
    width: 100%;
    justify-content: center;
    gap: 0.5rem;
  }
  .preferences button {
    font-size: 0.8125rem;
  }
  p {
    font-size: 1.0625rem;
  }
}
</style>
