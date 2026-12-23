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

const accounts = ref<Account[]>([])
const search = ref('')
const pending = ref(false)
const error = ref(false)
const saved = ref('')
const matches = computed(() => {
  const query = search.value.trim().toLowerCase()
  return accounts.value.filter(
    (user) => user.name.toLowerCase().includes(query) || user.email?.includes(query),
  )
})

async function update(user?: Account) {
  if (pending.value) return
  pending.value = true
  error.value = false
  saved.value = ''
  try {
    if (user) {
      const { id, role, disabled } = user
      await $fetch('/api/admin/users', { method: 'POST', body: { id, role, disabled } })
      saved.value = user.name
    } else {
      accounts.value = await $fetch('/api/admin/users')
    }
  } catch {
    error.value = true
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
    <p v-if="error" role="alert">
      {{
        ms
          ? 'Permintaan gagal. Muat semula dan cuba lagi.'
          : 'Request failed. Reload and try again.'
      }}
    </p>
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
        <button :disabled="pending">{{ ms ? 'Simpan akses' : 'Save access' }}</button>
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
