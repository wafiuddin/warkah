<script setup lang="ts">
import type { Language } from '~/utils/reading'

type State = 'draft' | 'submitted' | 'changes' | 'approved' | 'scheduled' | 'published'
type Metadata = {
  description?: string
  translationSlug?: string
  cover?: string
  alt?: string
  credit?: string
}
type HistoryItem = {
  version: number
  action: string
  at: string
  actor: string
  note: string
  scheduledAt: string | null
}
type Viewer = { id: string; name: string; role: 'writer' | 'editor' | 'administrator' }
type Article = {
  state: State
  metadata: Metadata
  liveSlug?: string | null
  scheduledAt?: string | null
  note?: string
  views?: number
  id?: string
  version?: number
  slug: string
  title: string
  locale: Language
  html: string
  status: 'draft' | 'published' | 'scheduled'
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
const viewer = ref<Viewer>()
const history = ref<HistoryItem[]>([])
const scheduledAt = ref('')
const feedback = ref('')
const conflict = ref(false)
const recoverable = ref<Article>()
let editingBackup = false
const writer = computed(() => viewer.value?.role === 'writer')
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const localTime = (value: string) =>
  new Date(value).toLocaleString(ms.value ? 'ms-MY' : 'en-MY', { timeZone })
const states = computed(() => ({
  draft: ms.value ? 'Draf' : 'Draft',
  submitted: ms.value ? 'Untuk semakan' : 'In review',
  changes: ms.value ? 'Perubahan diminta' : 'Changes requested',
  approved: ms.value ? 'Diluluskan' : 'Approved',
  scheduled: ms.value ? 'Dijadualkan' : 'Scheduled',
  published: ms.value ? 'Diterbitkan' : 'Published',
}))
const error = ref('')
const notice = ref('')
const preview = ref<string | null>(null)
const title = ref<HTMLInputElement>()
const metadata = ref<HTMLFormElement>()

function emptyArticle(): Article {
  return {
    title: '',
    slug: '',
    locale: ms.value ? 'ms' : 'en',
    html: '',
    status: 'draft',
    state: 'draft',
    metadata: {},
  }
}

const article = ref(emptyArticle())
const original = shallowRef(emptyArticle())
const slugEdited = ref(false)
const editSession = ref(0)
const live = computed(() => original.value.status === 'published')
const locked = computed(
  () =>
    article.value.state === 'scheduled' ||
    (writer.value && ['submitted', 'approved'].includes(article.value.state)),
)
const dirty = computed(() => {
  const { title, slug, locale, html } = original.value
  const draft = article.value
  return (
    title !== draft.title ||
    slug !== draft.slug ||
    locale !== draft.locale ||
    html !== draft.html ||
    JSON.stringify(original.value.metadata) !== JSON.stringify(draft.metadata)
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
  editingBackup = false
  original.value = item
  article.value = { ...item, metadata: { ...item.metadata } }
  feedback.value = ''
  scheduledAt.value = ''
  history.value = []
  conflict.value = false
  slugEdited.value = !!item.id
  preview.value = null
  error.value = ''
  notice.value = ''
}

async function edit(item: Article) {
  await pending
  // The pending autosave may have replaced the row that was clicked.
  const current = item.id ? articles.value.find((saved) => saved.id === item.id) : item
  if (!current || !canLeave()) return
  setArticle(current)
  title.value?.focus()
}

function lock() {
  if (dirty.value && viewer.value) backup()
  access.value = 'locked'
  setArticle(emptyArticle())
  viewer.value = undefined
  history.value = []
  recoverable.value = undefined
  articles.value = []
  preview.value = null
  error.value = ms.value ? 'Sila log masuk semula.' : 'Your session expired. Sign in again.'
}

async function request(action: () => Promise<void>, saving = false) {
  if (busy.value) return
  busy.value = true
  await pending
  // A queued autosave must not clear a failed submission's validation message.
  if (saving) clearTimeout(timer)
  error.value = ''
  notice.value = ''
  try {
    await action()
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { statusMessage?: string } }
    if (saving && dirty.value) backup()
    if (status === 409) conflict.value = true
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
  const account = await $fetch<Viewer | null>('/api/account')
  const saved = await $fetch<Article[]>('/api/studio/articles')
  if (!account) throw new Error('Session required')
  if (viewer.value && account.id !== viewer.value.id) {
    if (dirty.value) backup()
    recoverable.value = undefined
    setArticle(emptyArticle())
  }
  articles.value = saved
  viewer.value = account
  const current = saved.find((item) => item.id === article.value.id)
  if (current && current.version !== original.value.version) {
    if (dirty.value) showConflict()
    else setArticle(current)
  }
  try {
    const stored = sessionStorage.getItem(backupKey())
    if (stored && !editingBackup) {
      const draft = JSON.parse(stored) as Article
      if (!draft.id || saved.some((item) => item.id === draft.id)) recoverable.value = draft
    }
  } catch {
    /* Storage can be disabled. */
  }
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
    setArticle(emptyArticle())
    clearBackup()
    lock()
    error.value = ''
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
    const saved = await $fetch<Article>('/api/studio/unpublish', {
      method: 'POST',
      body: { id, version },
    })
    updateList(saved)
    if (dirty.value) {
      original.value = saved
      article.value = {
        ...article.value,
        version: saved.version,
        status: 'draft',
        state: 'draft',
        liveSlug: null,
      }
    } else setArticle(saved)
    notice.value = ms.value ? 'Draf disimpan.' : 'Draft saved.'
  })
}

function updateList(saved: Article) {
  articles.value = [saved, ...articles.value.filter((item) => item.id !== saved.id)]
  history.value = []
}

function backupKey() {
  return 'warkah-unsaved-' + viewer.value?.id
}

// Only failed saves leave a copy in this tab. Never render its HTML without a server preview.
function backup() {
  try {
    sessionStorage.setItem(backupKey(), JSON.stringify(article.value))
    editingBackup = true
    recoverable.value = undefined
  } catch {
    /* Keep the editor open when storage is unavailable. */
  }
}
function clearBackup() {
  editingBackup = false
  recoverable.value = undefined
  try {
    sessionStorage.removeItem(backupKey())
  } catch {
    /* Private browsing can disable storage. */
  }
}
function showConflict() {
  conflict.value = true
  error.value = ms.value
    ? 'Versi lebih baharu tersedia. Simpan perubahan sebagai draf baharu.'
    : 'A newer revision is available. Keep your changes in a new draft.'
}
async function recover() {
  await pending
  if (!recoverable.value || busy.value || !canLeave()) return
  const saved = articles.value.find((item) => item.id === recoverable.value?.id)
  const draft = recoverable.value
  setArticle(saved ?? emptyArticle())
  article.value = {
    ...article.value,
    // Keep the revision we actually edited so a recovered draft cannot
    // silently overwrite work saved from another browser.
    version: draft.version,
    title: draft.title,
    slug: draft.slug,
    locale: draft.locale,
    html: draft.html,
    metadata: { ...draft.metadata },
  }
  if (saved && saved.version !== draft.version) showConflict()
  editingBackup = true
  recoverable.value = undefined
}
function forkDraft() {
  const { title, locale, html, metadata, slug } = article.value
  const keepBackup = editingBackup
  setArticle(emptyArticle())
  editingBackup = keepBackup
  Object.assign(article.value, {
    title,
    locale,
    html,
    metadata,
    slug: slug.slice(0, 114).replace(/-$/, '') + '-copy',
  })
  slugEdited.value = true
}

function save(status: 'draft' | 'published' | 'submitted') {
  if (!metadata.value?.reportValidity()) return
  request(async () => {
    const saved = await $fetch<Article>('/api/studio/articles', {
      method: 'POST',
      body: { ...article.value, status },
    })
    updateList(saved)
    if (editingBackup) clearBackup()
    setArticle(saved)
    notice.value =
      status === 'draft'
        ? ms.value
          ? 'Draf disimpan.'
          : 'Draft saved.'
        : states.value[saved.state]
  }, true)
}

function decide(action: string, revision?: number) {
  if (
    action === 'restore' &&
    !window.confirm(
      ms.value ? 'Pulihkan sebagai draf baharu?' : 'Restore this revision as a new draft?',
    )
  )
    return
  request(async () => {
    const { id, version } = original.value
    const saved = await $fetch<Article>('/api/studio/decisions', {
      method: 'POST',
      body: {
        id,
        version,
        action,
        revision,
        note: feedback.value,
        scheduledAt: action === 'schedule' ? new Date(scheduledAt.value).toISOString() : undefined,
      },
    })
    updateList(saved)
    setArticle(saved)
    notice.value = states.value[saved.state]
  })
}

function toggleHistory() {
  if (history.value.length) {
    history.value = []
    return
  }
  request(async () => {
    history.value = await $fetch<HistoryItem[]>('/api/studio/history', {
      query: { id: article.value.id },
    })
  })
}

let timer: ReturnType<typeof setTimeout>
let pending: Promise<void> | undefined
async function autosave() {
  if (!dirty.value || conflict.value || locked.value || access.value !== 'ready') return
  if (busy.value || pending) {
    timer = setTimeout(autosave, 3500)
    return
  }
  if (!metadata.value?.checkValidity() || !article.value.html.trim()) return
  const session = editSession.value
  const draft = {
    ...article.value,
    metadata: { ...article.value.metadata },
    status: 'draft',
    autosave: true,
  }
  pending = $fetch<Article>('/api/studio/articles', { method: 'POST', body: draft })
    .then((saved) => {
      if (editSession.value !== session) return
      updateList(saved)
      // Only reconcile the version and workflow fields. Typing and selection can continue.
      original.value = {
        ...saved,
        title: draft.title,
        html: draft.html,
        metadata: { ...draft.metadata },
      }
      Object.assign(article.value, {
        id: saved.id,
        version: saved.version,
        state: saved.state,
        status: saved.status,
        note: saved.note,
      })
      if (editingBackup) clearBackup()
      notice.value = ms.value ? 'Draf disimpan secara automatik.' : 'Draft autosaved.'
      error.value = ''
    })
    .catch((cause) => {
      if (editSession.value !== session) return
      backup()
      if (cause.status === 401) lock()
      else {
        conflict.value = cause.status === 409
        error.value =
          cause.data?.statusMessage ||
          (ms.value ? 'Gagal menyimpan draf.' : 'Autosave failed. Try Save draft again.')
      }
    })
    .finally(() => {
      pending = undefined
    })
}
watch(
  article,
  () => {
    clearTimeout(timer)
    if (dirty.value) timer = setTimeout(autosave, 3500)
  },
  { deep: true },
)

function setCover(item: { url: string; alt: string; credit: string }) {
  Object.assign(article.value.metadata, { cover: item.url, alt: item.alt, credit: item.credit })
}

function warn(event: BeforeUnloadEvent) {
  if (dirty.value) event.preventDefault()
}
onBeforeRouteLeave(() => canLeave())
onMounted(() => {
  window.addEventListener('beforeunload', warn)
  request(load)
})
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warn)
  clearTimeout(timer)
})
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
          <NuxtLink to="/account">{{
            ms
              ? 'Log masuk dengan akaun penulis atau penyunting'
              : 'Sign in with a writer or editor account'
          }}</NuxtLink>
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
        <div class="identity">
          <NuxtLink to="/account">{{ viewer?.name }}</NuxtLink>
          <NuxtLink v-if="viewer?.role === 'administrator'" to="/admin">{{
            ms ? 'Pentadbiran' : 'Administration'
          }}</NuxtLink>
          <button
            type="button"
            class="kc-button kc-button--sm kc-button--ghost"
            :disabled="busy"
            @click="request(load)"
          >
            {{ ms ? 'Muat semula senarai' : 'Refresh list' }}
          </button>
        </div>
        <button
          v-if="recoverable"
          class="kc-button kc-button--secondary"
          :disabled="busy"
          @click="recover"
        >
          {{ ms ? 'Pulihkan perubahan' : 'Recover unsaved changes' }}
        </button>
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
            <small>{{ item.locale.toUpperCase() }} · {{ states[item.state] }}</small>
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
        <div class="details">
          <span class="kc-field__hint">
            {{ states[article.state] }}
            <template v-if="article.id">
              · v{{ article.version }} · {{ article.views ?? 0 }}
              {{ ms ? 'bacaan' : 'views' }}</template
            >
          </span>
          <p v-if="article.state === 'scheduled' && article.scheduledAt">
            {{ localTime(article.scheduledAt) }} · {{ timeZone }}
          </p>
          <p v-if="article.note">{{ article.note }}</p>
          <p v-if="live && article.state !== 'published'" class="kc-field__hint">
            {{
              ms
                ? 'Versi asal masih terbit sehingga semakan ini diterbitkan.'
                : 'Readers still see the published version until this revision goes live.'
            }}
          </p>
        </div>
        <fieldset :disabled="locked">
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
          <details>
            <summary>{{ ms ? 'Imej muka depan dan carian' : 'Cover and search details' }}</summary>
            <div class="details">
              <label class="kc-field"
                >{{ ms ? 'Huraian carian' : 'Search description' }}
                <textarea
                  v-model="article.metadata.description"
                  class="kc-control kc-control--area"
                  maxlength="300"
                />
              </label>
              <label class="kc-field"
                >{{ ms ? 'Pautan terjemahan' : 'Translation URL segment' }}
                <input
                  v-model="article.metadata.translationSlug"
                  class="kc-control"
                  maxlength="120"
                />
              </label>
              <StudioMediaLibrary :key="editSession" :ms="ms" @choose="setCover" />
              <template v-if="article.metadata.cover">
                <img
                  :src="article.metadata.cover"
                  :alt="article.metadata.alt || ''"
                  class="cover"
                />
                <div class="columns">
                  <label class="kc-field"
                    >{{ ms ? 'Teks alternatif muka depan' : 'Cover image description' }}
                    <input v-model="article.metadata.alt" class="kc-control" maxlength="300" />
                  </label>
                  <label class="kc-field"
                    >{{ ms ? 'Kredit' : 'Cover credit'
                    }}<input v-model="article.metadata.credit" class="kc-control" maxlength="200"
                  /></label>
                </div>
                <button
                  type="button"
                  class="kc-button kc-button--ghost"
                  @click="setCover({ url: '', alt: '', credit: '' })"
                >
                  {{ ms ? 'Buang imej' : 'Remove cover' }}
                </button>
              </template>
            </div>
          </details>
          <StudioSource
            v-if="preview === null"
            :key="editSession"
            v-model="article.html"
            :busy="busy || locked"
            :ms="ms"
            @expired="lock"
          />
          <article v-else :lang="article.locale" class="preview">
            <h2>{{ article.title }}</h2>
            <figure v-if="article.metadata.cover">
              <img :src="article.metadata.cover" :alt="article.metadata.alt || ''" class="cover" />
              <figcaption>{{ article.metadata.credit }}</figcaption>
            </figure>
            <ArticleBody :html="preview" />
          </article>
        </fieldset>
        <div class="row controls">
          <a v-if="live" :href="`/articles/${original.liveSlug}`" target="_blank" rel="noopener">
            {{ ms ? 'Lihat artikel' : 'View article' }}
            <kc-icon name="arrow-up-right" aria-hidden="true" />
          </a>
          <button
            v-if="article.id"
            class="kc-button kc-button--sm kc-button--ghost"
            :aria-expanded="!!history.length"
            @click="toggleHistory"
          >
            {{ ms ? 'Sejarah' : 'History' }}
          </button>
          <div class="row">
            <button v-if="live && !writer" class="kc-button kc-button--ghost" @click="unpublish">
              {{ ms ? 'Tarik balik' : 'Unpublish' }}
            </button>
            <template v-if="!locked">
              <button class="kc-button kc-button--secondary" @click="save('draft')">
                {{ ms ? 'Simpan draf' : 'Save draft' }}
              </button>
              <button
                v-if="dirty || !['submitted', 'approved'].includes(article.state)"
                class="kc-button kc-button--secondary"
                @click="save('submitted')"
              >
                {{ ms ? 'Hantar untuk semakan' : 'Submit for review' }}
              </button>
              <button
                v-if="!writer && !['submitted', 'approved'].includes(article.state)"
                class="kc-button"
                @click="save('published')"
              >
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
            </template>
          </div>
        </div>
        <div
          v-if="!writer && !dirty && ['submitted', 'approved'].includes(article.state)"
          class="details"
        >
          <label class="kc-field"
            >{{ ms ? 'Nota penyunting' : 'Review note' }}
            <textarea v-model="feedback" class="kc-control kc-control--area" maxlength="1000" />
          </label>
          <div class="row">
            <button
              class="kc-button kc-button--secondary"
              :disabled="!feedback.trim()"
              @click="decide('request')"
            >
              {{ ms ? 'Minta perubahan' : 'Request changes' }}
            </button>
            <button
              v-if="article.state === 'submitted'"
              class="kc-button"
              @click="decide('approve')"
            >
              {{ ms ? 'Luluskan' : 'Approve' }}
            </button>
            <button v-else class="kc-button" @click="decide('publish')">
              {{ ms ? 'Terbitkan' : 'Publish' }}
            </button>
          </div>
          <div v-if="article.state === 'approved'" class="row">
            <label class="kc-field"
              >{{ ms ? 'Masa terbitan' : 'Publication time' }} ({{ timeZone }})
              <input v-model="scheduledAt" type="datetime-local" class="kc-control" />
            </label>
            <button
              class="kc-button kc-button--secondary"
              :disabled="!scheduledAt"
              @click="decide('schedule')"
            >
              {{ ms ? 'Jadualkan' : 'Schedule' }}
            </button>
          </div>
        </div>
        <button
          v-if="!writer && article.state === 'scheduled'"
          class="kc-button kc-button--secondary"
          @click="decide('cancel')"
        >
          {{ ms ? 'Batal jadual' : 'Cancel schedule' }}
        </button>
        <button v-if="conflict" class="kc-button kc-button--secondary" @click="forkDraft">
          {{ ms ? 'Salin ke draf baharu' : 'Copy to a new draft' }}
        </button>
        <ol v-if="history.length" class="details history">
          <li v-for="entry in history" :key="entry.version" class="row">
            <div>
              <strong>v{{ entry.version }} · {{ entry.actor }} · {{ entry.action }}</strong>
              <div>{{ localTime(entry.at) }} · {{ timeZone }}</div>
              <div v-if="entry.note">{{ entry.note }}</div>
              <div v-if="entry.scheduledAt">
                {{ states.scheduled }} · {{ localTime(entry.scheduledAt) }}
              </div>
            </div>
            <button
              v-if="!locked && entry.version !== article.version"
              :disabled="dirty"
              class="kc-button kc-button--sm kc-button--secondary"
              @click="decide('restore', entry.version)"
            >
              {{ ms ? 'Pulihkan' : 'Restore' }} v{{ entry.version }}
            </button>
          </li>
        </ol>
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
.identity {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 1rem;
  overflow-wrap: anywhere;
}
summary {
  cursor: pointer;
  font-weight: 600;
}
.details {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  overflow-wrap: anywhere;
}
.details p,
.history {
  margin: 0;
}
details .details {
  margin-top: 1rem;
}
.history {
  padding: 0;
}
.history li {
  border-top: 1px solid var(--kc-line);
  padding-block: 0.75rem;
}
.cover {
  width: 100%;
  max-height: 22rem;
  object-fit: contain;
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
    flex: 1 1 auto;
  }
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
