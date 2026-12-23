<script setup lang="ts">
// Only the server's sanitized preview or published article may supply this HTML.
defineProps<{ html: string }>()
</script>

<template>
  <div class="prose" v-html="html" />
</template>

<style scoped>
.prose {
  margin: 1.75rem auto 0;
  max-width: 42rem;
  font:
    400 clamp(1.0625rem, 1.6vw, 1.25rem) / 1.8 Georgia,
    serif;
  overflow-wrap: anywhere;
}
.prose :deep(:is(h1, h2, h3, h4, h5, h6)) {
  font-family: var(--kc-display);
  line-height: 1.16;
  margin: 1.5em 0 0.45em;
}
.prose :deep(a) {
  color: var(--kc-brand);
  text-underline-offset: 0.15em;
}
.prose :deep(img) {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 1.5rem auto 0.5rem;
}
.prose :deep(figure) {
  margin: 2em 0;
}
.prose :deep(figcaption) {
  color: var(--kc-muted);
  text-align: center;
  font: 500 0.9375rem/1.5 var(--kc-font);
}
.prose :deep(blockquote) {
  margin: 1.5em 0;
  padding-inline-start: 1.2em;
  border-inline-start: 3px solid var(--kc-clay);
  font:
    italic 1.15em/1.6 Georgia,
    serif;
}
.prose :deep(:is(pre, table)) {
  display: block;
  overflow: auto;
  max-width: 100%;
  border-collapse: collapse;
}
.prose :deep(:is(th, td, pre)) {
  padding: 0.5em 0.75em;
  border: 1px solid var(--kc-edge);
}
</style>
