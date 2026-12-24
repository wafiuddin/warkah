<script setup lang="ts">
import type { Language } from '~/utils/reading'

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const route = useRoute()
const heading = computed(() => (ms.value ? 'Cari artikel' : 'Search stories'))
const { data: settings } = await useFetch('/api/settings')
const { data, error } = await useFetch('/api/search', { query: computed(() => route.query) })
const selectors = computed(() => {
  const fields = [
    {
      key: 'category',
      label: ms.value ? 'Kategori' : 'Category',
      options: data.value?.categories,
    },
    { key: 'tag', label: ms.value ? 'Topik' : 'Tag', options: data.value?.tags },
    { key: 'author', label: ms.value ? 'Penulis' : 'Author', options: data.value?.authors },
    {
      key: 'locale',
      label: ms.value ? 'Bahasa' : 'Language',
      options: [
        { slug: 'en', name: 'English' },
        { slug: 'ms', name: 'Bahasa Melayu' },
      ],
    },
  ] as const
  return fields.map((field) => {
    const selected = data.value?.filters[field.key]
    return {
      ...field,
      selected,
      unavailable: selected && !field.options?.some((option) => option.slug === selected),
    }
  })
})
const destination = (page: number) => ({
  path: '/search',
  query: { ...data.value?.filters, page: String(page) },
})
useHead(() => ({
  title: heading.value + ' · ' + (settings.value?.title || 'Warkah'),
  meta: [{ name: 'robots', content: 'noindex,follow' }],
}))
</script>

<template>
  <main>
    <h1>{{ heading }}</h1>
    <form method="get" action="/search" role="search">
      <label class="kc-field query">
        <span class="kc-field__label">{{
          ms ? 'Tajuk atau teks artikel' : 'Title or article text'
        }}</span>
        <input type="search" name="q" class="kc-control" :value="data?.filters.q" maxlength="160" />
      </label>
      <button class="kc-button" type="submit">
        <kc-icon name="search" aria-hidden="true" />{{ ms ? 'Cari' : 'Search' }}
      </button>
      <div class="filters">
        <label v-for="filter in selectors" :key="filter.key" class="kc-field">
          <span class="kc-field__label">{{ filter.label }}</span>
          <select class="kc-control" :name="filter.key">
            <option value="">{{ ms ? 'Semua' : 'All' }}</option>
            <option v-if="filter.unavailable" :value="filter.selected" selected>
              {{ ms ? 'Tidak tersedia' : 'Unavailable' }} ({{ filter.selected }})
            </option>
            <option
              v-for="option in filter.options"
              :key="option.slug"
              :value="option.slug"
              :selected="filter.selected === option.slug"
            >
              {{ option.name }}
            </option>
          </select>
        </label>
      </div>
    </form>
    <div class="toolbar">
      <h2>{{ ms ? 'Hasil carian' : 'Results' }}</h2>
      <a href="/search">{{ ms ? 'Kosongkan carian' : 'Clear search' }}</a>
    </div>
    <p v-if="error" role="alert">
      {{
        ms
          ? 'Carian gagal. Semak tetapan carian dan cuba lagi.'
          : 'Search failed. Check the filters and try again.'
      }}
    </p>
    <template v-else-if="data">
      <ReaderStoryList v-if="data.results.length" :stories="data.results" />
      <p v-else role="status">
        {{
          ms
            ? 'Tiada artikel ditemui. Cuba kata kunci atau penapis lain.'
            : 'No stories found. Try another keyword or filter.'
        }}
      </p>
      <nav
        v-if="data.hasNext || data.page > 1"
        :aria-label="ms ? 'Halaman hasil carian' : 'Search result pages'"
      >
        <a v-if="data.page > 1" rel="prev" :href="$router.resolve(destination(data.page - 1)).href">
          ← {{ ms ? 'Sebelumnya' : 'Previous' }}
        </a>
        <span aria-current="page">{{ ms ? 'Halaman' : 'Page' }} {{ data.page }}</span>
        <a v-if="data.hasNext" rel="next" :href="$router.resolve(destination(data.page + 1)).href">
          {{ ms ? 'Seterusnya' : 'Next' }} →
        </a>
      </nav>
    </template>
  </main>
</template>

<style scoped>
main {
  max-width: 62rem;
  width: 100%;
  min-width: 0;
  margin-inline: auto;
  padding-block: clamp(1.5rem, 5vw, 4rem);
}
h1 {
  margin: 0 0 0.45em;
  font: 600 clamp(2.5rem, 6vw, 5rem) / 1.05 var(--kc-display);
  letter-spacing: -0.04em;
}
form,
.filters {
  display: grid;
  align-items: end;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1rem;
}
.filters {
  grid-column: 1/-1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
label {
  min-width: 0;
}
.toolbar,
nav {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: center;
  justify-content: space-between;
  margin-block: 2.5rem 1rem;
}
h2 {
  color: var(--kc-clay);
  font: 700 0.875rem/1.5 var(--kc-font);
  letter-spacing: 0.12em;
  text-transform: uppercase;
  margin: 0;
}
a {
  color: var(--kc-brand);
  font: 600 0.9375rem/1.5 var(--kc-font);
  text-underline-offset: 0.25em;
}
a:focus-visible {
  outline: 3px solid var(--kc-focus);
  outline-offset: 4px;
}
p {
  border-top: 1px solid var(--kc-edge);
  padding-top: 1.5rem;
  color: var(--kc-muted);
}
nav {
  justify-content: center;
  border-top: 1px solid var(--kc-edge);
  padding-top: 1rem;
  margin-top: 0;
}
@media (max-width: 48rem) {
  .filters {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 32rem) {
  form {
    grid-template-columns: minmax(0, 1fr);
  }
  .filters {
    gap: 0.75rem;
  }
}
</style>
