<script setup lang="ts">
import { Node } from '@tiptap/core'
import { Image } from '@tiptap/extension-image'
import { TableKit } from '@tiptap/extension-table'
import { StarterKit } from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'

const { initial, ms, busy } = defineProps<{ initial: string; ms: boolean; busy?: boolean }>()
const emit = defineEmits<{ change: [html: string] }>()

const figure = Node.create({
  name: 'figure',
  group: 'block',
  content: 'image figcaption?',
  isolating: true,
  parseHTML: () => [{ tag: 'figure' }],
  renderHTML: () => ['figure', 0],
})
const caption = Node.create({
  name: 'figcaption',
  content: 'inline*',
  parseHTML: () => [{ tag: 'figcaption' }],
  renderHTML: () => ['figcaption', 0],
})

const editor = useEditor({
  // Only the sanitized preview enters the parser. Opening it must not rewrite the source.
  content: initial,
  onUpdate: ({ editor, transaction }) => {
    // A focus transaction can add the empty paragraph below an image.
    if (transaction.docChanged) emit('change', editor.getHTML())
  },
  extensions: [
    StarterKit.configure({
      link: {
        openOnClick: false,
        linkOnPaste: false,
        autolink: false,
        HTMLAttributes: { target: null },
      },
    }),
    Image.configure({ HTMLAttributes: { loading: 'lazy', referrerpolicy: 'no-referrer' } }),
    TableKit,
    figure,
    caption,
  ],
  editable: !busy,
  enableInputRules: false,
  enablePasteRules: false,
  editorProps: {
    attributes: {
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': ms ? 'Isi artikel' : 'Article body',
      'aria-describedby': 'source-hint',
    },
    handleDOMEvents: {
      paste(view, event) {
        event.preventDefault()
        const text = event.clipboardData?.getData('text/plain')
        if (text) view.pasteText(text, event)
        return true
      },
      drop(_, event) {
        event.preventDefault()
        return true
      },
    },
  },
})
watch(
  () => busy,
  () => editor.value?.setEditable(!busy, false),
)

function active(tag: string) {
  const names: Record<string, string> = {
    p: 'paragraph',
    strong: 'bold',
    em: 'italic',
    ul: 'bulletList',
    ol: 'orderedList',
    pre: 'codeBlock',
  }
  return tag === 'h2'
    ? editor.value?.isActive('heading', { level: 2 })
    : editor.value?.isActive(names[tag] ?? tag)
}

function format(tag: string) {
  const chain = editor.value?.chain().focus()
  if (tag === 'p') chain?.setParagraph().run()
  if (tag === 'h2') chain?.toggleHeading({ level: 2 }).run()
  if (tag === 'strong') chain?.toggleBold().run()
  if (tag === 'em') chain?.toggleItalic().run()
  if (tag === 'blockquote') chain?.toggleBlockquote().run()
  if (tag === 'ul') chain?.toggleBulletList().run()
  if (tag === 'ol') chain?.toggleOrderedList().run()
  if (tag === 'pre') chain?.toggleCodeBlock().run()
  if (tag === 'table') chain?.insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()
}

function selectedText() {
  if (!editor.value) return ''
  const { doc, selection } = editor.value.state
  return doc.textBetween(selection.from, selection.to, ' ')
}

function insertLink(href: string, text: string, media: boolean) {
  const link = { type: 'text', text, marks: [{ type: 'link', attrs: { href } }] }
  const card = { type: 'blockquote', content: [{ type: 'paragraph', content: [link] }] }
  editor.value
    ?.chain()
    .focus()
    .insertContent(media ? card : link)
    .run()
}

function insertImage(src: string, alt: string, description: string) {
  const image = { type: 'image', attrs: { src, alt } }
  const label = { type: 'figcaption', content: [{ type: 'text', text: description }] }
  const content = description ? { type: 'figure', content: [image, label] } : image
  editor.value?.chain().focus().insertContent(content).run()
}

defineExpose({ active, format, insertImage, insertLink, selectedText })
</script>

<template>
  <div v-if="editor?.isActive('table')" class="table-actions">
    <button
      type="button"
      class="kc-button kc-button--sm kc-button--secondary"
      @click="editor.chain().focus().addRowAfter().run()"
    >
      {{ ms ? 'Tambah baris' : 'Add row' }}
    </button>
    <button
      type="button"
      class="kc-button kc-button--sm kc-button--secondary"
      @click="editor.chain().focus().addColumnAfter().run()"
    >
      {{ ms ? 'Tambah lajur' : 'Add column' }}
    </button>
    <button
      type="button"
      class="kc-button kc-button--sm kc-button--ghost"
      @click="editor.chain().focus().deleteTable().run()"
    >
      {{ ms ? 'Padam jadual' : 'Remove table' }}
    </button>
  </div>
  <EditorContent :editor="editor" class="visual" />
</template>

<style scoped>
.visual :deep(.tiptap) {
  min-height: 19rem;
  padding: 1rem;
  background: var(--kc-paper);
  border: 1px solid var(--kc-edge);
  border-radius: var(--kc-radius);
  font:
    1.125rem/1.65 Georgia,
    serif;
  overflow-wrap: anywhere;
}
.visual :deep(.tiptap:focus-visible),
.visual :deep(.ProseMirror-selectednode) {
  outline: 2px solid var(--kc-focus);
  outline-offset: 2px;
}
.visual :deep(:is(p, h2, figure, blockquote)) {
  margin: 0 0 0.8em;
}
.visual :deep(h2) {
  font: 600 2rem/1.16 var(--kc-display);
}
.visual :deep(blockquote) {
  border-inline-start: 3px solid var(--kc-clay);
  padding-inline-start: 1rem;
  font-style: italic;
}
.visual :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0.5rem auto;
}
.visual :deep(figcaption) {
  text-align: center;
  color: var(--kc-muted);
  font: 500 0.9375rem/1.5 var(--kc-font);
}
.visual :deep(a) {
  color: var(--kc-brand);
}
.visual :deep(pre) {
  overflow: auto;
}
.table-actions {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
}
.visual :deep(.tiptap) {
  overflow-x: auto;
}
.visual :deep(table) {
  width: 100%;
  border-collapse: collapse;
}
.visual :deep(:is(td, th)) {
  border: 1px solid var(--kc-edge);
  padding: 0.5rem;
}
.visual :deep(th),
.visual :deep(.selectedCell) {
  background: var(--kc-tint);
}
</style>
