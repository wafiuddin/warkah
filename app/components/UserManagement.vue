<script setup lang="ts">
import type { Language } from '~/utils/reading'

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const roles = computed(() => ({
  reader: ms.value ? 'Pembaca' : 'Reader',
  writer: ms.value ? 'Penulis' : 'Writer',
  editor: ms.value ? 'Penyunting' : 'Editor',
  administrator: ms.value ? 'Pentadbir' : 'Administrator',
}))

type Account = {
  id: string
  name: string
  email: string | null
  role: keyof typeof roles.value
  self: boolean
  owner: boolean
  disabled: boolean
}

type Access = Pick<Account, 'role' | 'disabled'>
type Row = Account & { expected: Access }
const accounts = ref<Row[]>([])
const search = ref('')
const pending = ref(false)
const error = ref('')
const saved = ref('')
const matches = computed(() => {
  const query = search.value.trim().toLowerCase()
  return accounts.value.filter(
    (user) => user.name.toLowerCase().includes(query) || user.email?.includes(query),
  )
})

function changed(user: Row) {
  return user.role !== user.expected.role || user.disabled !== user.expected.disabled
}

async function update(user?: Row) {
  if (pending.value || (user && !changed(user))) return
  pending.value = true
  error.value = ''
  saved.value = ''
  try {
    if (user) {
      const { id, role, disabled, expected } = user
      await $fetch('/api/admin/users', { method: 'POST', body: { id, role, disabled, expected } })
      user.expected = { role, disabled }
      saved.value = user.name
    } else {
      const members = await $fetch<Account[]>('/api/admin/users')
      accounts.value = members.map((member) => ({
        ...member,
        expected: { role: member.role, disabled: member.disabled },
      }))
    }
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { data?: Access } }
    if (status === 409 && user && data?.data) {
      user.expected = data.data
      error.value = ms.value
        ? 'Akses telah berubah. Semak tetapan terkini sebelum mencuba lagi.'
        : 'Access changed elsewhere. Review the latest settings before trying again.'
    } else {
      error.value = ms.value
        ? 'Permintaan gagal. Muat semula dan cuba lagi.'
        : 'Request failed. Reload and try again.'
    }
    if (user) Object.assign(user, user.expected)
  } finally {
    pending.value = false
  }
}

onMounted(() => update())
</script>

<template>
  <section aria-labelledby="users-title">
    <h2 id="users-title">{{ ms ? 'Pengguna dan peranan' : 'Users and roles' }}</h2>
    <p>
      {{
        ms
          ? 'Menyimpan perubahan akan menamatkan semua sesi pengguna tersebut.'
          : 'Saving changes signs that user out on every device.'
      }}
    </p>
    <label
      >{{ ms ? 'Cari nama atau e-mel' : 'Find by name or email' }}
      <input v-model="search" type="search" />
    </label>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-else-if="saved" role="status">
      {{ ms ? 'Akses dikemas kini untuk' : 'Updated access for' }} {{ saved }}.
    </p>
    <p v-else-if="!matches.length && !pending">
      {{ ms ? 'Tiada padanan.' : 'No matching accounts.' }}
    </p>
    <form
      v-for="user in matches"
      :key="user.id"
      :aria-label="user.email || user.name"
      @change="saved = ''"
      @submit.prevent="update(user)"
    >
      <div>
        <strong>{{ user.name }}</strong>
        <span v-if="user.self"> ({{ ms ? 'Anda' : 'You' }})</span>
        <div>{{ user.email || (ms ? 'Pemilik penerbitan' : 'Publication owner') }}</div>
      </div>
      <span v-if="user.owner || user.self">{{ roles[user.role] }}</span>
      <template v-else>
        <label
          >{{ ms ? 'Peranan' : 'Role' }}
          <select v-model="user.role" :disabled="pending">
            <option v-for="(label, role) in roles" :key="role" :value="role">{{ label }}</option>
          </select>
        </label>
        <label
          ><input v-model="user.disabled" type="checkbox" :disabled="pending" />
          {{ ms ? 'Sekat akaun' : 'Disable account' }}</label
        >
        <button :disabled="pending || !changed(user)">
          {{ ms ? 'Simpan akses' : 'Save access' }}
        </button>
      </template>
    </form>
  </section>
</template>

<style scoped>
section {
  min-width: 0;
  overflow-wrap: anywhere;
}
form {
  padding: 1rem 0;
  border-bottom: 1px solid var(--kc-edge);
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
}
form > div {
  flex: 1 1 16rem;
  min-width: 0;
}
label {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
input[type='search'],
select,
button {
  min-width: 0;
  max-width: 100%;
  border: 1px solid var(--kc-muted);
  border-radius: 0.375rem;
  background: var(--kc-paper);
  color: var(--kc-ink);
  font: inherit;
  padding: 0.65rem;
}
button:disabled {
  cursor: default;
  opacity: 0.6;
}
button {
  color: var(--kc-paper);
  background: var(--kc-ink);
  cursor: pointer;
}
:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 3px;
}
</style>
