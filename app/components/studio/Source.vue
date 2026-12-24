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
const libraryUrl = ref('')
const newUpload = ref(false)
const altText = ref('')
const credit = ref('')
const linkDialog = ref<HTMLDialogElement>()
const mediaCard = ref(false)
const href = ref('')
const linkLabel = ref('')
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
      ['ul', ms ? 'Senarai' : 'Bullet list'],
      ['ol', ms ? 'Senarai bernombor' : 'Numbered list'],
      ['pre', ms ? 'Blok kod' : 'Code block'],
      ['table', ms ? 'Jadual' : 'Table'],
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
    // Use the sanitized document and keep unsupported structures in HTML mode.
    const template = document.createElement('template')
    template.innerHTML = preview.html
    const supported =
      'p,h1,h2,h3,h4,h5,h6,br,hr,strong,b,i,em,s,u,blockquote,img,figure,figcaption,pre,code,a,ul,ol,li,table,tbody,thead,tfoot,tr,td,th,col,colgroup'
    for (const node of template.content.querySelectorAll('*')) {
      if (!node.matches(supported)) return unsupported()
      if (node instanceof HTMLTableCellElement && (node.colSpan > 50 || node.rowSpan > 100))
        return unsupported()
    }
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
  else if (tag === 'ul' || tag === 'ol') insert(`<${tag}><li>`, `</li></${tag}>`)
  else if (tag === 'pre') insert('<pre><code>', '</code></pre>')
  else if (tag === 'table')
    insert('<table><tr><th>', '</th><th></th></tr><tr><td></td><td></td></tr></table>')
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
  libraryUrl.value = ''
  newUpload.value = false
  altText.value = ''
  credit.value = ''
  error.value = ''
}

function chooseMedia(item: { url: string; alt: string; credit: string }) {
  libraryUrl.value = item.url
  newUpload.value = false
  altText.value = item.alt
  credit.value = item.credit
}

function showLink(media: boolean) {
  mediaCard.value = media
  href.value = ''
  linkLabel.value = source.value
    ? html.value.slice(source.value.selectionStart, source.value.selectionEnd)
    : (editor.value?.selectedText() ?? '')
  linkDialog.value?.showModal()
}

function insertLink() {
  let url: URL
  try {
    url = new URL(href.value)
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error()
  } catch {
    error.value = ms ? 'Gunakan pautan HTTPS.' : 'Use an HTTPS link.'
    return
  }
  const text = linkLabel.value.trim() || url.hostname
  linkDialog.value?.close()
  if (visual.value) return editor.value?.insertLink(url.href, text, mediaCard.value)
  const link = `<a href="${escapeText(url.href)}">${escapeText(text)}</a>`
  insert(mediaCard.value ? `<blockquote><p>${link}</p></blockquote>` : link)
}

async function addImage() {
  const fields = new FormData(imageForm.value)
  const file = fields.get('file')
  const alt = altText.value.trim()
  const caption = [String(fields.get('caption')).trim(), credit.value.trim()]
    .filter(Boolean)
    .join(' · ')
  if (!libraryUrl.value && (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024)) {
    error.value = ms ? 'Pilih imej sehingga 5 MiB.' : 'Choose an image up to 5 MiB.'
    return
  }
  if (!alt) {
    error.value = ms ? 'Terangkan imej ini.' : 'Describe the image.'
    return
  }
  uploading.value = true
  try {
    let url = libraryUrl.value
    if (!url && file instanceof File) {
      const uploaded = await $fetch<{ url: string }>('/api/studio/images', {
        method: 'POST',
        headers: { 'Content-Type': file.type },
        body: file,
      })
      url = uploaded.url
      // Reuse the uploaded file if saving library details fails and the author retries.
      libraryUrl.value = url
      newUpload.value = true
    }
    if (newUpload.value) {
      await $fetch('/api/studio/media', {
        method: 'POST',
        body: { id: url.split('/').pop(), alt, credit: credit.value.trim() },
      })
    }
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
        type="button"
        class="kc-button kc-button--sm kc-button--ghost"
        :disabled="switching"
        @click="showLink(false)"
      >
        {{ ms ? 'Pautan' : 'Link' }}
      </button>
      <button
        type="button"
        class="kc-button kc-button--sm kc-button--ghost"
        :disabled="switching"
        @click="showLink(true)"
      >
        {{ ms ? 'Kad media' : 'Media card' }}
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
    <dialog ref="linkDialog" aria-labelledby="link-heading" @close="error = ''">
      <form @submit.prevent="insertLink">
        <h2 id="link-heading">
          {{ mediaCard ? (ms ? 'Kad media' : 'Media card') : ms ? 'Pautan' : 'Link' }}
        </h2>
        <p v-if="mediaCard" class="kc-field__hint">
          {{
            ms
              ? 'Pembaca membuka media di laman asal.'
              : 'Readers open the media on its original site.'
          }}
        </p>
        <label class="kc-field"
          >URL<input v-model="href" class="kc-control" type="url" placeholder="https://" required
        /></label>
        <label class="kc-field"
          >{{ ms ? 'Teks pautan' : 'Link text'
          }}<input v-model="linkLabel" class="kc-control" required
        /></label>
        <span v-if="error" role="alert" class="kc-field__error">{{ error }}</span>
        <div class="formats">
          <button type="button" class="kc-button kc-button--ghost" @click="linkDialog?.close()">
            {{ ms ? 'Batal' : 'Cancel' }}
          </button>
          <button class="kc-button" type="submit">{{ ms ? 'Sisip pautan' : 'Insert link' }}</button>
        </div>
      </form>
    </dialog>
    <dialog
      ref="imageDialog"
      aria-labelledby="image-heading"
      @cancel="uploading && $event.preventDefault()"
      @close="resetImageForm"
    >
      <h2 id="image-heading">{{ ms ? 'Sisip imej' : 'Insert image' }}</h2>
      <details>
        <summary>{{ ms ? 'Guna imej sedia ada' : 'Reuse an image' }}</summary>
        <StudioMediaLibrary :ms="ms" @choose="chooseMedia" />
      </details>
      <form ref="imageForm" @submit.prevent="addImage">
        <div v-if="libraryUrl" class="formats">
          <img :src="libraryUrl" width="84" :alt="altText" />
          <button
            class="kc-button kc-button--ghost"
            type="button"
            :disabled="uploading"
            @click="resetImageForm"
          >
            {{ ms ? 'Muat naik fail lain' : 'Upload another file' }}
          </button>
        </div>
        <label v-else class="kc-field">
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
          <input
            v-model="altText"
            name="alt"
            class="kc-control"
            maxlength="300"
            :disabled="uploading"
            required
          />
        </label>
        <label class="kc-field">
          <span class="kc-field__label">{{ ms ? 'Kredit imej' : 'Image credit' }}</span>
          <input v-model="credit" class="kc-control" maxlength="180" :disabled="uploading" />
        </label>
        <label class="kc-field">
          <span class="kc-field__label">{{ ms ? 'Kapsyen (pilihan)' : 'Caption (optional)' }}</span>
          <input name="caption" class="kc-control" :disabled="uploading" />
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
details {
  margin-block: 1rem;
}
summary {
  cursor: pointer;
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
