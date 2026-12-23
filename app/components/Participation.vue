<script setup lang="ts">
const props = defineProps<{ slug: string; language: 'ms' | 'en' }>()
const ms = computed(() => props.language === 'ms')
const path = `/api/community/${props.slug}` as const
const { data, refresh } = await useFetch(path, { server: false, immediate: false })
const pending = ref(false)
const message = ref('')
const text = ref('')

async function act(
  action: 'save' | 'like' | 'report' | 'comment',
  extra: Record<string, unknown> = {},
) {
  if (pending.value) return
  pending.value = true
  message.value = ''
  try {
    await $fetch(path, { method: 'POST', body: { action, ...extra } })
    if (action === 'comment') text.value = ''
    if (action === 'report')
      message.value = ms.value ? 'Dilaporkan untuk semakan.' : 'Reported for review.'
    await refresh()
  } catch {
    message.value = ms.value
      ? 'Sila cuba lagi atau log masuk semula.'
      : 'Please try again or sign in again.'
  } finally {
    pending.value = false
  }
}
onMounted(() => {
  refresh()
  $fetch(path, { method: 'POST', body: { action: 'view' } }).catch(() => {})
})
</script>
<template>
  <section v-if="data" class="discussion">
    <h2>{{ ms ? 'Ruangan pembaca' : 'Reader discussion' }}</h2>
    <div v-if="data.signedIn" class="actions">
      <button
        class="kc-button kc-button--secondary"
        :aria-pressed="data.saved"
        :disabled="pending"
        @click="act('save', { enabled: !data.saved })"
      >
        {{ data.saved ? (ms ? 'Disimpan' : 'Saved') : ms ? 'Simpan' : 'Save article' }}
      </button>
      <button
        class="kc-button kc-button--secondary"
        :aria-pressed="data.liked"
        :disabled="pending"
        @click="act('like', { enabled: !data.liked })"
      >
        {{ data.liked ? (ms ? 'Disukai' : 'Liked') : ms ? 'Suka' : 'Like' }} · {{ data.likes }}
      </button>
    </div>
    <p v-else>
      <NuxtLink to="/account">{{
        ms
          ? 'Log masuk untuk menyimpan artikel dan berkongsi pendapat.'
          : 'Sign in to save this article or join the discussion.'
      }}</NuxtLink>
    </p>
    <form v-if="data.signedIn" @submit.prevent="act('comment', { text })">
      <label class="kc-field"
        ><span class="kc-field__label">{{ ms ? 'Komen' : 'Comment' }}</span>
        <textarea
          class="kc-control kc-control--area"
          v-model="text"
          required
          maxlength="1500"
          rows="3"
        />
      </label>
      <button class="kc-button" :disabled="pending || !text.trim()">
        {{ ms ? 'Hantar komen' : 'Post comment' }}
      </button>
    </form>
    <p role="status">{{ message }}</p>
    <ul>
      <li v-for="entry in data.comments" :key="entry.id">
        <strong>{{ entry.name }}</strong>
        <p>{{ entry.text }}</p>
        <button
          v-if="data.signedIn && !entry.own"
          class="kc-button kc-button--sm kc-button--ghost"
          :disabled="pending"
          @click="act('report', { id: entry.id })"
        >
          {{ ms ? 'Laporkan' : 'Report' }}
        </button>
      </li>
    </ul>
  </section>
</template>
<style scoped>
.discussion {
  max-width: 42rem;
  margin: 3rem auto 0;
  padding-top: 1.5rem;
  border-top: 1px solid var(--kc-edge);
  overflow-wrap: anywhere;
  font: 400 1rem/1.55 var(--kc-font);
}
h2 {
  font: 600 2rem var(--kc-display);
  margin: 0 0 1rem;
}
a {
  color: var(--kc-brand);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
button[aria-pressed='true'] {
  background: var(--kc-tint);
  text-decoration: underline;
}
form {
  margin-top: 1.5rem;
}
form button {
  margin-top: 0.75rem;
}
ul {
  list-style: none;
  padding: 0;
}
li {
  padding-block: 1rem;
  border-top: 1px solid var(--kc-line);
}
li p {
  white-space: pre-line;
  margin: 0.25rem 0;
}
</style>
