<script setup lang="ts">
import type { Language } from '~/utils/reading'

type Article = {
  id?: string
  version?: number
  slug: string
  title: string
  locale: Language
  html: string
  status: 'draft' | 'published'
}

const language = useCookie('warkah-language')
const ms = computed(() => language.value === 'ms')
const heading = computed(() => (ms.value ? 'Studio penulisan' : 'Writing studio'))
useHead(() => ({
  title: `${heading.value} · Warkah`,
  meta: [{ name: 'robots', content: 'noindex,nofollow' }],
}))

const access = ref<'checking' | 'disabled' | 'locked' | 'ready'>('checking')
const password = ref('')
const articles = ref<Article[]>([])
const busy = ref(false)
const error = ref('')
const notice = ref('')
const preview = ref<string | null>(null)
const title = ref<HTMLInputElement>()
const metadata = ref<HTMLFormElement>()

function emptyArticle(): Article {
  return { title: '', slug: '', locale: ms.value ? 'ms' : 'en', html: '', status: 'draft' }
}

const article = ref(emptyArticle())
const original = shallowRef(emptyArticle())
const slugEdited = ref(false)
const editSession = ref(0)
const live = computed(() => original.value.status === 'published')
const dirty = computed(() => {
  const { title, slug, locale, html } = original.value
  const draft = article.value
  return (
    title !== draft.title || slug !== draft.slug || locale !== draft.locale || html !== draft.html
  )
})
const canLeave = () =>
  !dirty.value ||
  window.confirm(ms.value ? 'Buang perubahan yang belum disimpan?' : 'Discard unsaved changes?')

function suggestSlug() {
  if (slugEdited.value) return
  article.value.slug = article.value.title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 120)
    .replace(/^-|-$/g, '')
}

function setArticle(item: Article) {
  editSession.value++
  original.value = item
  article.value = { ...item }
  slugEdited.value = !!item.id
  preview.value = null
  error.value = ''
  notice.value = ''
}

function edit(item: Article) {
  if (!canLeave()) return
  setArticle(item)
  title.value?.focus()
}

function lock() {
  access.value = 'locked'
  articles.value = []
  preview.value = null
  error.value = ms.value ? 'Sila log masuk semula.' : 'Your session expired. Sign in again.'
}

async function request(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { statusMessage?: string } }
    if (status === 401) {
      if (access.value === 'ready') lock()
      else if (access.value === 'checking') access.value = 'locked'
      else error.value = ms.value ? 'Kata laluan salah.' : 'Incorrect password.'
    } else if (status === 503 && access.value !== 'ready') {
      access.value = 'disabled'
    } else {
      if (access.value === 'checking') access.value = 'locked'
      error.value =
        data?.statusMessage || (ms.value ? 'Cuba lagi.' : 'Something went wrong. Try again.')
    }
  } finally {
    busy.value = false
    password.value = ''
  }
}

async function load() {
  articles.value = await $fetch<Article[]>('/api/studio/articles')
  access.value = 'ready'
}

function signIn() {
  request(async () => {
    await $fetch('/api/studio/login', { method: 'POST', body: { password: password.value } })
    await load()
  })
}

function signOut() {
  if (!canLeave()) return
  request(async () => {
    await $fetch('/api/studio/logout', { method: 'POST', body: {} })
    lock()
    setArticle(emptyArticle())
  })
}

function togglePreview() {
  if (preview.value !== null) {
    preview.value = null
    return
  }
  request(async () => {
    const result = await $fetch<{ html: string }>('/api/studio/preview', {
      method: 'POST',
      body: { html: article.value.html },
    })
    preview.value = result.html
  })
}

function unpublish() {
  if (
    !window.confirm(
      ms.value
        ? 'Tarik balik terbitan? Perubahan baharu masih perlu disimpan.'
        : 'Move the published version to drafts? Any new edits will still need saving.',
    )
  )
    return
  request(async () => {
    const { id, version } = original.value
    const result = await $fetch('/api/studio/unpublish', { method: 'POST', body: { id, version } })
    const saved: Article = { ...original.value, ...result, status: 'draft' }
    articles.value = [saved, ...articles.value.filter((item) => item.id !== id)]
    original.value = saved
    article.value = { ...article.value, ...result, status: 'draft' }
    notice.value = ms.value ? 'Draf disimpan.' : 'Draft saved.'
  })
}

function save(status: Article['status']) {
  if (!metadata.value?.reportValidity()) return
  request(async () => {
    const saved = await $fetch<Article>('/api/studio/articles', {
      method: 'POST',
      body: { ...article.value, status },
    })
    articles.value = [saved, ...articles.value.filter((item) => item.id !== saved.id)]
    setArticle(saved)
    notice.value = live.value
      ? ms.value
        ? 'Artikel diterbitkan.'
        : 'Article published.'
      : ms.value
        ? 'Draf disimpan.'
        : 'Draft saved.'
  })
}

function warn(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
onBeforeRouteLeave(() => canLeave())
onMounted(() => {
  window.addEventListener('beforeunload', warn)
  request(load)
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
</script>

<template>
  <div class="studio">
    <header>
      <NuxtLink class="brand" to="/" lang="ms"
        >Warkah <bdi dir="rtl" lang="ms-Arab">ورقة</bdi></NuxtLink
      >
      <button
        v-if="access === 'ready'"
        class="kc-button kc-button--ghost"
        :disabled="busy"
        @click="signOut"
      >
        {{ ms ? 'Log keluar' : 'Sign out' }}
      </button>
      <kc-icon v-else name="songket" size="24" aria-hidden="true" />
    </header>
    <main v-if="access !== 'ready'" class="welcome">
      <div class="entry">
        <span class="eyebrow"
          ><kc-icon name="lock" aria-hidden="true" />
          {{ ms ? 'Akses peribadi' : 'Private access' }}</span
        >
        <h1>{{ heading }}</h1>
        <p v-if="access === 'disabled'">
          {{
            ms
              ? 'Studio belum diaktifkan. Hubungi pentadbir laman ini.'
              : 'The studio is disabled. Contact your site administrator.'
          }}
        </p>
        <p v-else-if="access === 'checking'" role="status">{{ ms ? 'Memuatkan…' : 'Loading…' }}</p>
        <form v-else @submit.prevent="signIn">
          <label class="kc-field">
            <span class="kc-field__label">{{ ms ? 'Kata laluan studio' : 'Studio password' }}</span>
            <input
              v-model="password"
              class="kc-control"
              type="password"
              autocomplete="current-password"
              required
            />
          </label>
          <p v-if="error" role="alert" class="kc-field__error">{{ error }}</p>
          <button class="kc-button" :disabled="busy">
            {{ ms ? 'Log masuk' : 'Sign in' }}<kc-icon name="arrow-right" aria-hidden="true" />
          </button>
        </form>
      </div>
      <img src="/river.svg" alt="" width="460" height="510" />
    </main>
    <main v-else class="workspace">
      <aside>
        <div class="row">
          <h2 class="eyebrow">{{ ms ? 'Artikel' : 'Articles' }} · {{ articles.length }}</h2>
          <button
            class="kc-button kc-button--sm kc-button--secondary"
            :disabled="busy"
            @click="edit(emptyArticle())"
          >
            <kc-icon name="plus" aria-hidden="true" /> {{ ms ? 'Artikel baharu' : 'New article' }}
          </button>
        </div>
        <div class="stories">
          <button
            v-for="item in articles"
            :key="item.id"
            class="story"
            :aria-current="item.id === article.id"
            :disabled="busy"
            @click="edit(item)"
          >
            <span :lang="item.locale">{{ item.title }}</span>
            <small
              >{{ item.locale.toUpperCase() }} ·
              {{
                item.status === 'published'
                  ? ms
                    ? 'Diterbitkan'
                    : 'Published'
                  : ms
                    ? 'Draf'
                    : 'Draft'
              }}</small
            >
          </button>
        </div>
        <p v-if="!articles.length" class="kc-field__hint">
          {{ ms ? 'Tiada artikel disimpan.' : 'No saved articles yet.' }}
        </p>
      </aside>
      <fieldset :disabled="busy" :aria-busy="busy">
        <div class="row">
          <h1>
            {{
              article.id
                ? ms
                  ? 'Sunting artikel'
                  : 'Edit article'
                : ms
                  ? 'Tulis artikel'
                  : 'Write an article'
            }}
          </h1>
          <button
            class="kc-button kc-button--ghost"
            :aria-pressed="preview !== null"
            @click="togglePreview"
          >
            <kc-icon :name="preview === null ? 'eye' : 'code'" aria-hidden="true" />
            {{
              preview === null ? (ms ? 'Pratonton' : 'Preview') : ms ? 'Sunting HTML' : 'Edit HTML'
            }}
          </button>
        </div>
        <form ref="metadata" @submit.prevent>
          <label class="kc-field">
            <span class="kc-field__label">{{ ms ? 'Tajuk' : 'Title' }}</span>
            <input
              ref="title"
              v-model="article.title"
              class="kc-control"
              maxlength="180"
              required
              @input="suggestSlug"
            />
          </label>
          <div class="columns">
            <label class="kc-field">
              <span class="kc-field__label">Slug</span>
              <input
                v-model="article.slug"
                class="kc-control"
                maxlength="120"
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                autocapitalize="off"
                spellcheck="false"
                @input="slugEdited = true"
              />
            </label>
            <label class="kc-field">
              <span class="kc-field__label">{{ ms ? 'Bahasa' : 'Language' }}</span>
              <select v-model="article.locale" class="kc-control">
                <option value="en" lang="en">English</option>
                <option value="ms" lang="ms">Bahasa Melayu</option>
              </select>
            </label>
          </div>
        </form>
        <StudioSource
          v-if="preview === null"
          :key="editSession"
          v-model="article.html"
          :busy="busy"
          :ms="ms"
          @expired="lock"
        />
        <article v-else :lang="article.locale" class="preview">
          <h2>{{ article.title }}</h2>
          <ArticleBody :html="preview" />
        </article>
        <div class="row controls">
          <a v-if="live" :href="`/articles/${original.slug}`" target="_blank" rel="noopener">
            {{ ms ? 'Lihat artikel' : 'View article' }}
            <kc-icon name="arrow-up-right" aria-hidden="true" />
          </a>
          <span v-else class="kc-field__hint">{{ ms ? 'Draf peribadi' : 'Private draft' }}</span>
          <div class="row">
            <button
              class="kc-button kc-button--secondary"
              @click="live ? unpublish() : save('draft')"
            >
              {{ live ? (ms ? 'Tarik balik' : 'Unpublish') : ms ? 'Simpan draf' : 'Save draft' }}
            </button>
            <button class="kc-button" @click="save('published')">
              {{
                live
                  ? ms
                    ? 'Kemas kini terbitan'
                    : 'Update publication'
                  : ms
                    ? 'Terbitkan'
                    : 'Publish'
              }}
            </button>
          </div>
        </div>
        <span v-if="error" role="alert" class="kc-field__error">{{ error }}</span>
        <span role="status" class="status">{{
          dirty ? (ms ? 'Perubahan belum disimpan' : 'Unsaved changes') : notice
        }}</span>
      </fieldset>
    </main>
  </div>
</template>

<style scoped>
.studio {
  min-width: 0;
}
header,
.row,
.eyebrow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  flex-wrap: wrap;
}
header {
  padding-block: 1rem;
  border-bottom: 4px double var(--kc-ink);
  color: var(--kc-clay);
}
a {
  color: var(--kc-brand);
  font-weight: 600;
}
a:focus-visible,
.story:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: -3px;
}
.brand {
  font: 600 2.45rem/1.2 var(--kc-title);
  text-decoration: none;
}
bdi {
  font: 600 1.7rem var(--kc-jawi);
  color: var(--kc-clay);
}
.welcome,
.workspace {
  display: grid;
  gap: clamp(1.5rem, 4vw, 4rem);
  padding-block: 2rem;
}
.welcome {
  grid-template-columns: minmax(0, 26rem) minmax(0, 24rem);
  justify-content: space-evenly;
  align-items: center;
  min-height: 62svh;
}
.welcome img {
  width: 100%;
  height: auto;
}
.entry h1 {
  margin: 0.5rem 0 2rem;
  font-size: clamp(3rem, 5.5vw, 5rem);
}
.eyebrow {
  justify-content: start;
  font: 700 0.78rem/1.4 var(--kc-font);
  color: var(--kc-clay);
  text-transform: uppercase;
  letter-spacing: 0.12em;
}
h1,
h2 {
  margin: 0;
  font: 600 clamp(2rem, 4vw, 3rem) / 1.05 var(--kc-display);
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}
.workspace {
  grid-template-columns: minmax(14rem, 25%) minmax(0, 1fr);
  align-items: start;
}
.stories {
  max-height: 66svh;
  overflow: auto;
  margin-top: 1rem;
}
.story {
  display: grid;
  gap: 0.3rem;
  width: 100%;
  border: 0;
  border-top: 1px solid var(--kc-line);
  padding: 1rem 0.75rem;
  text-align: start;
  font: 600 1rem/1.4 var(--kc-font);
  overflow-wrap: anywhere;
  cursor: pointer;
  color: var(--kc-ink);
  background: transparent;
}
.story:hover,
.story[aria-current='true'] {
  background: var(--kc-tint);
}
small {
  color: var(--kc-muted);
  font-weight: 400;
}
fieldset,
form,
.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}
.columns {
  grid-template-columns: 2fr 1fr;
}
.preview {
  padding: clamp(0.75rem, 3vw, 2rem);
  background: var(--kc-paper);
  border-block: 1px solid var(--kc-line);
  overflow-wrap: anywhere;
}
.status {
  color: var(--kc-gold-ink);
  text-align: end;
  font-size: 0.9rem;
}
@media (max-width: 48rem) {
  .welcome,
  .workspace {
    grid-template-columns: minmax(0, 1fr);
  }
  .welcome {
    max-width: 26rem;
    margin: auto;
    min-height: 0;
  }
  .welcome img {
    max-width: 14rem;
    margin: auto;
  }
  .stories {
    max-height: 9rem;
  }
}
@media (max-width: 32rem) {
  .brand {
    font-size: 2rem;
  }
  bdi {
    font-size: 1.4rem;
  }
  header,
  fieldset > .row {
    gap: 0.5rem;
  }
  header .kc-button,
  fieldset .kc-button {
    padding-inline: 0.625rem;
  }
  .workspace {
    padding-top: 1rem;
  }
  .story {
    padding: 0.75rem;
  }
  .workspace h1 {
    font-size: 1.75rem;
  }
  .controls > .row {
    width: 100%;
    gap: 0.5rem;
  }
  .controls button {
    flex: 1 0 auto;
  }
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
