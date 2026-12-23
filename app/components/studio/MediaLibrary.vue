<script setup lang="ts">
defineProps<{ ms: boolean; manage?: boolean }>()
type Item = { id: string; url: string; alt: string; credit: string }
const emit = defineEmits<{ choose: [item: Item] }>()
const list = ref<Item[]>([])
const selected = ref<Item>()
const message = ref(false)
const busy = ref(false)
const panel = ref<HTMLDetailsElement>()
async function load() {
  if (!panel.value?.open) return
  busy.value = true
  message.value = false
  try {
    list.value = await $fetch('/api/studio/media')
  } catch {
    message.value = true
  } finally {
    busy.value = false
  }
}
async function choose() {
  if (!selected.value?.alt.trim()) return
  busy.value = true
  message.value = false
  try {
    const item = await $fetch('/api/studio/media', { method: 'POST', body: selected.value })
    if (panel.value) panel.value.open = false
    selected.value = undefined
    emit('choose', item)
  } catch {
    message.value = true
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <details ref="panel" @toggle="load">
    <summary>{{ ms ? 'Pustaka imej' : 'Image library' }}</summary>
    <p v-if="message" role="alert">{{ ms ? 'Imej tidak tersedia.' : 'Image unavailable.' }}</p>
    <p v-else-if="!busy && !list.length">
      {{ ms ? 'Muat naik imej dahulu.' : 'Upload an image to start your library.' }}
    </p>
    <div class="gallery">
      <button
        type="button"
        v-for="item in list"
        :key="item.id"
        :aria-pressed="selected?.id === item.id"
        @click="selected = { ...item }"
      >
        <img loading="lazy" :src="item.url" :alt="item.alt || item.id" width="88" height="68" />
      </button>
    </div>
    <div v-if="selected" class="fields">
      <label class="kc-field"
        >{{ ms ? 'Keterangan imej' : 'Image description'
        }}<input class="kc-control" v-model="selected.alt" maxlength="300"
      /></label>
      <label class="kc-field"
        >{{ ms ? 'Kredit foto' : 'Photo credit'
        }}<input class="kc-control" v-model="selected.credit" maxlength="180"
      /></label>
      <button
        type="button"
        class="kc-button kc-button--sm"
        :disabled="busy || !selected.alt.trim()"
        @click="choose"
      >
        {{ manage ? (ms ? 'Simpan butiran' : 'Save details') : ms ? 'Gunakan imej' : 'Use image' }}
      </button>
    </div>
  </details>
</template>
<style scoped>
summary {
  cursor: pointer;
  color: var(--kc-brand);
  font: 600 0.95rem/1.75 var(--kc-font);
}
.gallery {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  max-height: 13rem;
  overflow: auto;
  margin-block: 0.5rem;
}
.gallery button {
  padding: 2px;
  border: 2px solid transparent;
  background: var(--kc-tint);
  cursor: pointer;
}
.gallery button[aria-pressed='true'] {
  border-color: var(--kc-brand);
}
img {
  display: block;
  object-fit: cover;
}
.fields {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}
</style>
