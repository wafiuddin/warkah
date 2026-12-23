<script setup lang="ts">
const html = defineModel<string>({ required: true })
const { ms } = defineProps<{ ms: boolean }>()
const emit = defineEmits<{ expired: [] }>()
const source = ref<HTMLTextAreaElement>()
const imageDialog = ref<HTMLDialogElement>()
const imageForm = ref<HTMLFormElement>()
const uploading = ref(false)
const error = ref('')

const formats = computed(
  () =>
    [
      ['p', ms ? 'Perenggan' : 'Paragraph'],
      ['h2', ms ? 'Tajuk kecil' : 'Heading'],
      ['strong', ms ? 'Tebal' : 'Bold'],
      ['em', ms ? 'Condong' : 'Italic'],
      ['blockquote', ms ? 'Petikan' : 'Quote'],
    ] as const,
)

function insert(before: string, after = '') {
  const textarea = source.value!
  const start = textarea.selectionStart
  const end = textarea.selectionEnd
  const selected = after ? html.value.slice(start, end) : ''
  html.value = html.value.slice(0, start) + before + selected + after + html.value.slice(end)
  nextTick(() => {
    textarea.focus()
    textarea.setSelectionRange(start + before.length, start + before.length + selected.length)
  })
}

function escapeText(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function resetImageForm() {
  imageForm.value?.reset()
  error.value = ''
}

async function addImage() {
  const fields = new FormData(imageForm.value)
  const file = fields.get('file')
  const alt = String(fields.get('alt')).trim()
  const caption = String(fields.get('caption')).trim()
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
    error.value = ms ? 'Pilih imej sehingga 5 MiB.' : 'Choose an image up to 5 MiB.'
    return
  }
  if (!alt) {
    error.value = ms ? 'Terangkan imej ini.' : 'Describe the image.'
    return
  }
  uploading.value = true
  try {
    const { url } = await $fetch<{ url: string }>('/api/studio/images', {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
    })
    const img = `<img src="${escapeText(url)}" alt="${escapeText(alt)}">`
    const figure = caption
      ? `<figure>${img}<figcaption>${escapeText(caption)}</figcaption></figure>`
      : img
    imageDialog.value?.close()
    insert(figure)
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { statusMessage?: string } }
    if (status === 401) {
      imageDialog.value?.close()
      emit('expired')
    } else {
      error.value = data?.statusMessage || (ms ? 'Muat naik gagal.' : 'Image upload failed.')
    }
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <div class="kc-field">
    <div class="formats">
      <label for="source" class="kc-field__label">HTML</label>
      <button
        v-for="[tag, label] in formats"
        :key="tag"
        class="kc-button kc-button--sm kc-button--ghost"
        type="button"
        @click="insert(`<${tag}>`, `</${tag}>`)"
      >
        {{ label }}
      </button>
      <button
        class="kc-button kc-button--sm kc-button--secondary"
        type="button"
        @click="imageDialog?.showModal()"
      >
        <kc-icon name="image" aria-hidden="true" />
        {{ ms ? 'Sisip imej' : 'Insert image' }}
      </button>
    </div>
    <textarea
      id="source"
      ref="source"
      v-model="html"
      class="kc-control kc-control--area"
      maxlength="100000"
      rows="13"
      autocapitalize="off"
      spellcheck="false"
      :placeholder="ms ? '<p>Mulakan cerita anda…</p>' : '<p>Begin your story…</p>'"
      aria-describedby="source-hint"
    />
    <span id="source-hint" class="kc-field__hint">
      {{
        ms
          ? 'Kod yang tidak dibenarkan akan dibuang. Semak pratonton sebelum terbit.'
          : 'Unsupported markup is removed. Preview your story before publishing.'
      }}
    </span>
    <dialog
      ref="imageDialog"
      aria-labelledby="image-heading"
      @cancel="uploading && $event.preventDefault()"
      @close="resetImageForm"
    >
      <form ref="imageForm" @submit.prevent="addImage">
        <h2 id="image-heading">{{ ms ? 'Sisip imej' : 'Insert image' }}</h2>
        <label class="kc-field">
          <span class="kc-field__label">{{ ms ? 'Fail imej' : 'Image file' }}</span>
          <input
            name="file"
            class="kc-control kc-control--file"
            type="file"
            required
            accept="image/png,image/jpeg,image/webp"
          />
          <span class="kc-field__hint"
            >JPEG, PNG, WebP · {{ ms ? 'sehingga' : 'up to' }} 5 MiB</span
          >
        </label>
        <label class="kc-field">
          <span class="kc-field__label">{{ ms ? 'Teks alternatif' : 'Alt text' }}</span>
          <input name="alt" class="kc-control" required />
        </label>
        <label class="kc-field">
          <span class="kc-field__label">{{ ms ? 'Kapsyen (pilihan)' : 'Caption (optional)' }}</span>
          <input name="caption" class="kc-control" />
        </label>
        <span v-if="error" role="alert" class="kc-field__error">{{ error }}</span>
        <div class="formats">
          <button
            type="button"
            class="kc-button kc-button--ghost"
            :disabled="uploading"
            @click="imageDialog?.close()"
          >
            {{ ms ? 'Batal' : 'Cancel' }}
          </button>
          <button type="submit" class="kc-button" :disabled="uploading">
            {{ uploading ? '…' : ms ? 'Tambah ke artikel' : 'Add to article' }}
          </button>
        </div>
      </form>
    </dialog>
  </div>
</template>

<style scoped>
.formats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  align-items: center;
}
.formats > :first-child {
  margin-right: auto;
}
textarea {
  font: 0.95rem/1.65 var(--kc-mono);
  padding: 1rem;
}
dialog {
  width: min(24rem, calc(100% - 5rem));
  color: var(--kc-ink);
  background: var(--kc-paper);
  padding: 1.5rem;
  border-radius: var(--kc-radius-lg);
  border: 1px solid var(--kc-edge);
}
dialog::backdrop {
  background: rgb(16 10 4 / 0.58);
}
form {
  display: grid;
  gap: 1rem;
}
h2 {
  margin: 0;
  font: 600 2rem/1.1 var(--kc-display);
}
</style>
