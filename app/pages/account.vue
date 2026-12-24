<script setup lang="ts">
import type { Language } from '~/utils/reading'

type Mode = 'login' | 'register' | 'recover'
type Viewer = {
  id: string
  email: string | null
  name: string
  role: 'reader' | 'writer' | 'editor' | 'administrator'
  authorId: string | null
  bio: string
}

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const heading = computed(() => (ms.value ? 'Akaun saya' : 'My account'))
useHead(() => ({
  title: heading.value + ' · Warkah',
  meta: [{ name: 'robots', content: 'noindex,nofollow' }],
}))

const actions = computed(() => ({
  login: ms.value ? 'Log masuk' : 'Sign in',
  register: ms.value ? 'Daftar akaun' : 'Create account',
  recover: ms.value ? 'Pulihkan akaun' : 'Recover account',
}))
const mode = ref<Mode>('login')
const viewer = ref<Viewer | null>(null)
const registration = ref<{ available: boolean; open: boolean }>()
const name = ref('')
const email = ref('')
const password = ref('')
const bio = ref('')
const code = ref('')
const newCode = ref('')
const codeBox = ref<HTMLElement>()
const busy = ref(false)
const error = ref('')
const saved = ref(false)
watch([name, bio], () => {
  saved.value = false
})

function setViewer(user: Viewer | null) {
  viewer.value = user
  name.value = user?.name ?? ''
  bio.value = user?.bio ?? ''
  email.value = ''
  newCode.value = ''
}

function choose(next: Mode) {
  mode.value = next
  password.value = code.value = error.value = ''
  saved.value = false
}

async function request(action: () => Promise<void>) {
  if (busy.value) return
  error.value = ''
  saved.value = false
  busy.value = true
  try {
    await action()
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { statusMessage?: string } }
    if (!registration.value) {
      error.value = ms.value ? 'Akaun tidak dapat dimuatkan.' : 'Could not load your account.'
    } else if (status === 409 && viewer.value) {
      setViewer(null)
      registration.value = undefined
      error.value = ms.value
        ? 'Akaun telah bertukar. Muat semula untuk melihat akaun semasa.'
        : 'The signed-in account changed. Reload to see the current account.'
    } else if (status === 401 && viewer.value) {
      setViewer(null)
      error.value = ms.value ? 'Sesi tamat. Log masuk semula.' : 'Session expired. Sign in again.'
    } else if (status === 401) {
      error.value = ms.value
        ? 'Semak butiran log masuk atau kod pemulihan.'
        : 'Check your sign-in details or recovery code.'
    } else if (status === 403 && data?.statusMessage === 'Confirm your current password') {
      error.value = ms.value ? 'Semak kata laluan semasa anda.' : 'Check your current password.'
    } else if (status === 403 && data?.statusMessage === 'Registration closed') {
      registration.value.open = false
      choose('login')
      error.value = ms.value ? 'Akaun anda tidak didaftarkan.' : 'Your account was not created.'
    } else if (status === 409) {
      error.value = ms.value
        ? 'E-mel telah digunakan. Cuba log masuk.'
        : 'Email in use. Try signing in.'
    } else if (status === 429) {
      error.value = ms.value
        ? 'Terlalu banyak cubaan. Tunggu sebentar.'
        : 'Too many attempts. Wait a minute and retry.'
    } else {
      error.value = ms.value
        ? 'Semak maklumat anda dan cuba lagi.'
        : 'Check your details and try again.'
    }
  } finally {
    password.value = code.value = ''
    busy.value = false
  }
}

function loadAccount() {
  return request(async () => {
    const [settings, account] = await Promise.all([
      $fetch('/api/account/registration'),
      $fetch('/api/account'),
    ])
    registration.value = settings
    setViewer(account)
  })
}
onMounted(loadAccount)

async function showCode(value: string) {
  newCode.value = value
  choose('login')
  await nextTick()
  codeBox.value?.focus()
}

function authenticate() {
  return request(async () => {
    const credentials = { email: email.value, password: password.value }
    if (mode.value === 'login') {
      setViewer(await $fetch('/api/studio/login', { method: 'POST', body: credentials }))
      return
    }
    const response =
      mode.value === 'register'
        ? await $fetch('/api/account/register', {
            method: 'POST',
            body: { ...credentials, name: name.value },
          })
        : await $fetch('/api/account/recover', {
            method: 'POST',
            body: { ...credentials, recoveryCode: code.value },
          })
    setViewer(response.viewer)
    await showCode(response.recoveryCode)
  })
}

function replaceCode() {
  return request(async () => {
    const { recoveryCode } = await $fetch<{ recoveryCode: string }>('/api/account/recovery-code', {
      method: 'POST',
      body: { viewerId: viewer.value?.id, password: password.value },
    })
    await showCode(recoveryCode)
  })
}

function save() {
  return request(async () => {
    viewer.value = await $fetch('/api/account/profile', {
      method: 'POST',
      body: { viewerId: viewer.value?.id, name: name.value, bio: bio.value },
    })
    saved.value = true
  })
}

function logout() {
  return request(async () => {
    await $fetch('/api/studio/logout', { method: 'POST' })
    setViewer(null)
  })
}
</script>

<template>
  <main class="account">
    <h1>{{ heading }}</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <button v-if="!registration && error" @click="loadAccount">
      {{ ms ? 'Muat semula akaun' : 'Reload account' }}
    </button>
    <p v-if="!registration && !error" role="status">{{ ms ? 'Memuatkan…' : 'Loading…' }}</p>
    <p v-else-if="registration && !registration.available">
      {{ ms ? 'Akaun tidak tersedia di laman ini.' : 'Accounts are unavailable on this site.' }}
    </p>
    <template v-else-if="viewer">
      <section v-if="newCode" ref="codeBox" tabindex="-1" aria-labelledby="recovery-heading">
        <h2 id="recovery-heading">{{ ms ? 'Simpan kod pemulihan' : 'Save your recovery code' }}</h2>
        <p>
          {{
            ms
              ? 'Simpan kod sekali guna ini di tempat selamat sebelum meninggalkan halaman ini. Kod ini tidak akan dipaparkan lagi.'
              : 'Store this single-use code somewhere safe before leaving this page. You will need it to reset your password. It will only be shown once.'
          }}
        </p>
        <code>{{ newCode }}</code>
        <button type="button" @click="newCode = ''">
          {{ ms ? 'Kod sudah disimpan' : 'I saved my code' }}
        </button>
      </section>
      <p v-if="viewer.email">{{ viewer.email }}</p>
      <p v-else>{{ ms ? 'Pemilik penerbitan' : 'Publication owner' }}</p>
      <nav :aria-label="heading">
        <NuxtLink to="/saved">{{ ms ? 'Artikel disimpan' : 'Saved stories' }}</NuxtLink>
        <NuxtLink v-if="viewer.role !== 'reader'" to="/studio">{{
          ms ? 'Studio penulisan' : 'Writing studio'
        }}</NuxtLink>
        <NuxtLink v-if="viewer.role === 'administrator' || viewer.role === 'editor'" to="/admin">{{
          ms ? 'Pentadbiran' : 'Administration'
        }}</NuxtLink>
      </nav>
      <form @submit.prevent="save">
        <label
          >{{ ms ? 'Nama paparan' : 'Display name' }}
          <input
            v-model.trim="name"
            autocomplete="nickname"
            maxlength="80"
            :disabled="busy"
            required
          />
        </label>
        <label v-if="viewer.authorId"
          >{{ ms ? 'Biografi penulis' : 'Author biography' }}
          <textarea v-model.trim="bio" rows="4" maxlength="500" :disabled="busy" />
        </label>
        <p>
          {{
            ms
              ? 'Nama pada komen serta profil penulis boleh dilihat oleh orang ramai. E-mel anda kekal peribadi.'
              : 'Your name on comments and your author profile are public. Your email stays private.'
          }}
        </p>
        <p v-if="saved" role="status">{{ ms ? 'Profil disimpan.' : 'Profile saved.' }}</p>
        <div class="actions">
          <button class="primary" :disabled="busy">
            {{ ms ? 'Simpan profil' : 'Save profile' }}
          </button>
          <button type="button" :disabled="busy" @click="logout">
            {{ ms ? 'Log keluar' : 'Sign out' }}
          </button>
        </div>
      </form>
      <details v-if="viewer.email && !newCode">
        <summary>{{ ms ? 'Ganti kod pemulihan' : 'Replace recovery code' }}</summary>
        <form @submit.prevent="replaceCode">
          <p>
            {{
              ms
                ? 'Kod lama akan terbatal serta-merta.'
                : 'Your previous code will stop working immediately.'
            }}
          </p>
          <input type="hidden" autocomplete="username" :value="viewer.email" />
          <label
            >{{ ms ? 'Kata laluan semasa' : 'Current password' }}
            <input
              v-model="password"
              type="password"
              required
              maxlength="256"
              autocomplete="current-password"
            />
          </label>
          <button :disabled="busy">{{ ms ? 'Jana kod baharu' : 'Generate new code' }}</button>
        </form>
      </details>
    </template>
    <template v-else-if="registration">
      <form @submit.prevent="authenticate">
        <label v-if="mode === 'register'"
          >{{ ms ? 'Nama paparan' : 'Display name' }}
          <input v-model.trim="name" autocomplete="nickname" maxlength="80" required />
        </label>
        <label
          >{{ ms ? 'E-mel' : 'Email' }}
          <input
            v-model.trim="email"
            type="email"
            autocomplete="username"
            maxlength="254"
            required
          />
        </label>
        <label v-if="mode === 'recover'"
          >{{ ms ? 'Kod pemulihan' : 'Recovery code' }}
          <input v-model.trim="code" autocomplete="off" spellcheck="false" required />
        </label>
        <label
          >{{
            mode === 'recover'
              ? ms
                ? 'Kata laluan baharu'
                : 'New password'
              : ms
                ? 'Kata laluan'
                : 'Password'
          }}
          <input
            v-model="password"
            type="password"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            minlength="12"
            maxlength="256"
            :aria-describedby="mode !== 'login' ? 'password-hint' : undefined"
            required
          />
        </label>
        <p v-if="mode !== 'login'" id="password-hint">
          {{
            ms
              ? 'Gunakan sekurang-kurangnya 12 aksara. Simpan kod pemulihan yang akan dipaparkan selepas ini.'
              : 'Use at least 12 characters. Save the recovery code shown on the next screen.'
          }}
        </p>
        <button class="primary" :disabled="busy">{{ actions[mode] }}</button>
      </form>
      <div class="actions">
        <template v-for="(label, key) in actions" :key="key">
          <button
            v-if="mode !== key && (key !== 'register' || registration.open)"
            :disabled="busy"
            @click="choose(key)"
          >
            {{ label }}
          </button>
        </template>
      </div>
      <p v-if="!registration.open">{{ ms ? 'Pendaftaran ditutup.' : 'Registration is closed.' }}</p>
      <NuxtLink to="/studio">{{ ms ? 'Log masuk sebagai pemilik' : 'Owner sign-in' }}</NuxtLink>
    </template>
  </main>
</template>

<style scoped>
.account {
  width: min(100%, 32rem);
  min-width: 0;
  margin: auto;
  padding-block: clamp(1.75rem, 6vw, 4rem);
  font: 500 1rem/1.55 var(--kc-font);
  overflow-wrap: anywhere;
}
h1,
h2 {
  font: 600 clamp(2.5rem, 6vw, 3.6rem) / 1.1 var(--kc-display);
  margin: 0 0 1.4rem;
}
h2 {
  font-size: 2rem;
}
form,
label {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.4rem;
}
form {
  gap: 1rem;
  margin: 1rem 0;
}
p {
  margin: 0.25rem 0 0.75rem;
}
input,
textarea,
button,
summary {
  font: inherit;
  border: 1px solid var(--kc-muted);
  border-radius: 0.375rem;
  min-width: 0;
  padding: 0.65rem 0.875rem;
  background: var(--kc-paper);
  color: var(--kc-ink);
}
button {
  cursor: pointer;
  font-weight: 600;
}
button:disabled {
  cursor: wait;
  opacity: 0.6;
}
button.primary {
  color: var(--kc-paper);
  background: var(--kc-ink);
  border-color: var(--kc-ink);
}
nav,
.actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-block: 0.75rem;
}
a {
  color: var(--kc-brand);
  text-underline-offset: 0.2rem;
}
section,
[role='alert'] {
  background: var(--kc-tint);
  padding: 1rem;
  margin-bottom: 1.5rem;
  border-inline-start: 0.25rem solid var(--kc-brand);
}
code {
  user-select: all;
  display: block;
  font-size: 1.125rem;
  padding-block: 0.75rem 1.25rem;
}
:focus-visible,
section:focus {
  outline: 3px solid var(--kc-focus);
  outline-offset: 3px;
}
</style>
