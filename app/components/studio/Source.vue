<script setup lang="ts">
const html = defineModel<string>({ required: true })
const { ms, busy } = defineProps<{ ms: boolean; busy?: boolean }>()
const emit = defineEmits<{ expired: [] }>()
const source = ref<HTMLTextAreaElement>()
type Visual = (typeof import('./Visual.client.vue'))['default']
const visual = shallowRef<Visual>()
const editor = ref<InstanceType<Visual>>()
const initial = ref('')
const switching = ref(false)
const modeError = ref('')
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

async function showVisual() {
  if (visual.value || switching.value) return
  modeError.value = ''
  switching.value = true
  try {
    const [component, preview] = await Promise.all([
      import('./Visual.client.vue'),
      $fetch<{ html: string }>('/api/studio/preview', {
        method: 'POST',
        body: { html: html.value },
      }),
    ])
    initial.value = preview.html
    visual.value = component.default
  } catch (cause) {
    const { status, data } = cause as { status?: number; data?: { statusMessage?: string } }
    if (status === 401) emit('expired')
    else
      modeError.value =
        data?.statusMessage ||
        (ms ? 'Editor visual tidak tersedia.' : 'Could not load the visual editor.')
  } finally {
    switching.value = false
  }
}

function unsupported() {
  visual.value = undefined
  modeError.value = ms
    ? 'Teruskan menyunting dalam HTML untuk mengekalkan format ini.'
    : 'Keep editing in HTML source to preserve this formatting.'
}

function format(tag: string) {
  if (visual.value) editor.value?.format(tag)
  else insert(`<${tag}>`, `</${tag}>`)
}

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
    imageDialog.value?.close()
    if (visual.value) {
      editor.value?.insertImage(url, alt, caption)
      return
    }
    const img = `<img src="${escapeText(url)}" alt="${escapeText(alt)}">`
    const figure = caption
      ? `<figure>${img}<figcaption>${escapeText(caption)}</figcaption></figure>`
      : img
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
    <div class="modes" role="group" :aria-label="ms ? 'Mod suntingan' : 'Editing mode'">
      <button
        type="button"
        class="kc-button kc-button--sm"
        :class="{ 'kc-button--ghost': visual }"
        :disabled="switching"
        :aria-pressed="!visual"
        @click="visual = undefined"
      >
        <kc-icon name="code" aria-hidden="true" />
        {{ ms ? 'Kod HTML' : 'HTML source' }}
      </button>
      <button
        type="button"
        class="kc-button kc-button--sm"
        :class="{ 'kc-button--ghost': !visual }"
        :disabled="switching"
        :aria-busy="switching"
        :aria-pressed="!!visual"
        @click="showVisual"
      >
        <kc-icon name="edit" aria-hidden="true" />
        {{ ms ? 'Editor visual' : 'Visual editor' }}
      </button>
    </div>
    <span v-if="modeError" role="alert" class="kc-field__error">{{ modeError }}</span>
    <div class="formats">
      <span v-if="visual" class="kc-field__label">{{ ms ? 'Isi artikel' : 'Article body' }}</span>
      <label v-else for="source" class="kc-field__label">HTML</label>
      <button
        v-for="[tag, label] in formats"
        :key="tag"
        class="kc-button kc-button--sm kc-button--ghost"
        type="button"
        :disabled="switching"
        :aria-pressed="editor?.active(tag)"
        @mousedown.prevent
        @click="format(tag)"
      >
        {{ label }}
      </button>
      <button
        class="kc-button kc-button--sm kc-button--secondary"
        type="button"
        :disabled="switching"
        @click="imageDialog?.showModal()"
      >
        <kc-icon name="image" aria-hidden="true" />
        {{ ms ? 'Sisip imej' : 'Insert image' }}
      </button>
    </div>
    <component
      v-if="visual"
      :is="visual"
      ref="editor"
      :initial="initial"
      :ms="ms"
      :busy="busy"
      @change="html = $event"
      @unsupported="unsupported"
    />
    <textarea
      v-else
      id="source"
      ref="source"
      v-model="html"
      class="kc-control kc-control--area"
      maxlength="100000"
      rows="13"
      :disabled="switching"
      @input="modeError = ''"
      autocapitalize="off"
      spellcheck="false"
      :placeholder="ms ? '<p>Mulakan cerita anda…</p>' : '<p>Begin your story…</p>'"
      aria-describedby="source-hint"
    />
    <span v-if="visual" id="source-hint" class="kc-field__hint">
      {{
        ms
          ? 'Tampal sebagai teks biasa. Suntingan visual akan memformat semula HTML.'
          : 'Paste as plain text. Visual edits will reformat the HTML.'
      }}
    </span>
    <span v-else id="source-hint" class="kc-field__hint">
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
.modes,
.formats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  align-items: center;
}
.modes {
  padding-bottom: 0.6rem;
  border-bottom: 1px solid var(--kc-line);
}
.formats [aria-pressed='true'] {
  background: var(--kc-tint);
  text-decoration: underline;
}
.formats > :first-child {
  margin-right: auto;
}
@media (max-width: 32rem) {
  .modes {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .modes .kc-button,
  .kc-field > .formats .kc-button {
    padding-inline: 0.375rem;
    min-width: 0;
  }
  .kc-field > .formats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }
  .kc-field > .formats .kc-field__label {
    grid-column: 1 / -1;
  }
  .kc-field > .formats kc-icon {
    display: none;
  }
  .kc-field > .formats .kc-button {
    white-space: normal;
    line-height: 1.15;
  }
  dialog {
    max-width: calc(100% - 4rem);
  }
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
