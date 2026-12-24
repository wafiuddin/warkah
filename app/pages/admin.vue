<script setup lang="ts">
import { defineBarChart } from '@kaikid/kencana'
import { defineLineChart } from '@kaikid/kencana/plus'
import type { Language } from '~/utils/reading'

const props = defineProps<{ language: Language }>()
const ms = computed(() => props.language === 'ms')
const label = (en: string, malay: string) => (ms.value ? malay : en)
useHead(() => ({
  title: label('Publication desk', 'Meja penerbitan'),
  meta: [{ name: 'robots', content: 'noindex' }],
}))
const {
  data: desk,
  error,
  refresh,
} = await useFetch('/api/admin/publication', {
  server: false,
  // Each tag checkbox needs the latest array from the preceding selection.
  deep: true,
})
const section = ref('overview')
const message = ref('')
const busy = ref(false)
const current = ref('')
const selected = computed(() => desk.value?.stories.find((s) => s.id === current.value))
const ranking = computed(() =>
  (desk.value?.stories ?? []).filter((s) => s.live).sort((a, b) => b.views - a.views),
)
const pages = computed(() => ({
  overview: label('Overview', 'Ringkasan'),
  placement: label('Stories', 'Artikel'),
  discussion: label('Comments', 'Komen'),
  media: label('Images', 'Imej'),
  ...(desk.value?.admin
    ? {
        topics: label('Sections', 'Bahagian'),
        users: label('Users', 'Pengguna'),
        settings: label('Settings', 'Tetapan'),
        history: label('Activity', 'Aktiviti'),
      }
    : {}),
}))
const term = reactive({ action: 'category', name: '', slug: '' })
type Chart = HTMLElement & { items: { label: string; value: number }[] }
const chart = ref<Chart>()
const trend = ref<Chart>()
onMounted(() => {
  defineBarChart()
  defineLineChart()
})
watchEffect(() => {
  if (chart.value)
    chart.value.items = ranking.value.slice(0, 5).map((s) => {
      const letters = Array.from(s.title)
      return {
        label: letters.length > 24 ? letters.slice(0, 23).join('').trimEnd() + '…' : s.title,
        value: s.views,
      }
    })
  if (trend.value && desk.value) {
    const date = new Intl.DateTimeFormat(ms.value ? 'ms-MY' : 'en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      day: 'numeric',
      month: 'short',
    })
    trend.value.items = desk.value.week.map(({ day, views }) => ({
      label: date.format(new Date(day)),
      value: views,
    }))
  }
})

function selectSection(key: string) {
  section.value = key
  message.value = ''
}

async function save(action: string, values: object) {
  busy.value = true
  message.value = ''
  try {
    await $fetch('/api/admin/publication', { method: 'POST', body: { ...values, action } })
    await refresh()
    if (action === 'settings') await refreshNuxtData('publication-settings')
    message.value = label('Changes saved.', 'Perubahan disimpan.')
    if (values === term) Object.assign(term, { name: '', slug: '' })
  } catch {
    message.value = label(
      'Could not save. Check your permissions and the supplied values.',
      'Gagal menyimpan. Semak kebenaran dan butiran.',
    )
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <main>
    <header>
      <h1>{{ label('Publication desk', 'Meja penerbitan') }}</h1>
      <NuxtLink to="/studio">{{ label('Writing studio', 'Studio penulisan') }} →</NuxtLink>
    </header>
    <p v-if="error">
      {{
        label(
          'Editors and administrators can open this page.',
          'Halaman ini untuk penyunting dan pentadbir.',
        )
      }}
      <NuxtLink to="/account">{{ label('Account', 'Akaun') }}</NuxtLink>
    </p>
    <template v-else-if="desk">
      <nav :aria-label="label('Manage publication', 'Urus penerbitan')">
        <button
          v-for="(name, key) in pages"
          :key="key"
          :aria-current="key === section ? 'page' : undefined"
          @click="selectSection(String(key))"
        >
          {{ name }}
        </button>
      </nav>
      <p v-if="message" role="status">{{ message }}</p>
      <section v-if="section === 'overview'">
        <div class="metrics">
          <div>
            <strong>{{ ranking.length }}</strong
            >{{ label('Published', 'Diterbitkan') }}
          </div>
          <div>
            <strong>{{ ranking.reduce((n, s) => n + s.views, 0) }}</strong
            >{{ label('Views of live stories', 'Bacaan artikel awam') }}
          </div>
          <div>
            <strong>{{ desk.discussion.filter((c) => c.status === 'reported').length }}</strong
            >{{ label('Reports', 'Laporan') }}
          </div>
        </div>
        <h2>{{ label('Readership', 'Pembacaan') }}</h2>
        <p v-if="!ranking.length">
          {{
            label(
              'Publish a story to see readership.',
              'Terbitkan artikel untuk melihat data bacaan.',
            )
          }}
        </p>
        <div v-else class="analytics">
          <kc-bar-chart
            ref="chart"
            :label="label('Top five stories', 'Lima artikel teratas')"
            :unit="label('views', 'bacaan')"
          />
          <table>
            <caption>
              {{
                label('Views for all published articles', 'Bacaan semua artikel diterbitkan')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ label('Article', 'Artikel') }}</th>
                <th scope="col">{{ label('Views', 'Bacaan') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in ranking" :key="row.id">
                <th scope="row">
                  <NuxtLink :to="'/articles/' + row.slug" :lang="row.locale">{{
                    row.title
                  }}</NuxtLink>
                </th>
                <td>{{ row.views }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <h2>{{ label('Last seven days', 'Tujuh hari terakhir') }}</h2>
        <div class="analytics">
          <kc-line-chart
            ref="trend"
            :label="label('Daily views', 'Bacaan harian')"
            :unit="label('views', 'bacaan')"
          />
          <table>
            <caption>
              {{
                label(
                  'Views of live stories over the last seven days (MYT)',
                  'Bacaan artikel awam sepanjang tujuh hari terakhir (waktu Malaysia)',
                )
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ label('Date', 'Tarikh') }}</th>
                <th scope="col">{{ label('Views', 'Bacaan') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in desk.week" :key="row.day">
                <th scope="row">
                  <time :datetime="row.day">{{ row.day }}</time>
                </th>
                <td>{{ row.views }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <section v-else-if="section === 'placement'">
        <h2>{{ label('Story placement', 'Susunan artikel') }}</h2>
        <p>
          {{
            label(
              'Only published stories appear to readers.',
              'Hanya artikel diterbitkan dipaparkan kepada pembaca.',
            )
          }}
        </p>
        <label
          >{{ label('Article', 'Artikel') }}
          <select class="kc-control" v-model="current">
            <option value="">{{ label('Choose a story', 'Pilih artikel') }}</option>
            <option v-for="story in desk.stories" :value="story.id" :key="story.id">
              {{ story.title }} ({{ story.locale }})
            </option>
          </select>
        </label>
        <form v-if="selected" @submit.prevent="save('placement', selected)">
          <label
            ><input type="checkbox" v-model="selected.featured" />
            {{ label('Featured', 'Pilihan') }}</label
          >
          <label
            ><input type="checkbox" v-model="selected.breaking" />
            {{ label('Breaking news', 'Berita tergempar') }}</label
          >
          <label
            >{{ label('Category', 'Kategori')
            }}<select class="kc-control" v-model="selected.categoryId">
              <option v-for="s in desk.sections" :key="s.id" :value="s.id">{{ s.name }}</option>
            </select></label
          >
          <fieldset v-if="desk.topics.length">
            <legend>{{ label('Tags', 'Tag') }}</legend>
            <label v-for="topic in desk.topics" :key="topic.id"
              ><input v-model="selected.tags" type="checkbox" :value="topic.id" />
              {{ topic.name }}</label
            >
          </fieldset>
          <button :disabled="busy" class="kc-button">
            {{ label('Save placement', 'Simpan susunan') }}
          </button>
        </form>
      </section>
      <section v-else-if="section === 'discussion'">
        <h2>{{ label('Moderation', 'Penyederhanaan') }}</h2>
        <p v-if="!desk.discussion.length">{{ label('No comments yet.', 'Belum ada komen.') }}</p>
        <article v-for="entry in desk.discussion" :key="entry.id">
          <strong>{{ entry.name }} · {{ entry.title }}</strong>
          <p>{{ entry.text }}</p>
          <small>{{
            ms
              ? { reported: 'Dilaporkan', visible: 'Dipaparkan', removed: 'Dibuang' }[entry.status]
              : entry.status
          }}</small>
          <button
            v-if="entry.status !== 'visible'"
            :disabled="busy"
            class="kc-button kc-button--sm"
            @click="save('moderate', { id: entry.id, status: 'visible' })"
          >
            {{ label('Restore', 'Pulihkan') }}
          </button>
          <button
            v-if="entry.status !== 'removed'"
            :disabled="busy"
            class="kc-button kc-button--sm kc-button--secondary"
            @click="save('moderate', { id: entry.id, status: 'removed' })"
          >
            {{ label('Remove', 'Buang') }}
          </button>
        </article>
      </section>
      <section v-else-if="section === 'media'">
        <h2>{{ label('Image credits', 'Kredit imej') }}</h2>
        <StudioMediaLibrary
          :ms="ms"
          manage
          @choose="message = label('Image details saved.', 'Butiran imej disimpan.')"
        />
      </section>
      <template v-if="desk.admin">
        <section v-if="section === 'settings'">
          <h2>{{ label('Publication settings', 'Tetapan penerbitan') }}</h2>
          <form @submit.prevent="save('settings', desk.config)">
            <label
              >{{ label('Publication name', 'Nama penerbitan')
              }}<input v-model="desk.config.title" class="kc-control" maxlength="60" required
            /></label>
            <label
              >{{ label('Description', 'Keterangan')
              }}<textarea
                v-model="desk.config.description"
                class="kc-control kc-control--area"
                maxlength="280"
              />
            </label>
            <label
              ><input type="checkbox" v-model="desk.config.registrationOpen" />
              {{ label('Allow new registrations', 'Benarkan pendaftaran baharu') }}</label
            >
            <button class="kc-button" :disabled="busy">
              {{ label('Save settings', 'Simpan tetapan') }}
            </button>
          </form>
        </section>
        <section v-if="section === 'topics'">
          <h2>{{ label('Categories and tags', 'Kategori dan tag') }}</h2>
          <form @submit.prevent="save(term.action, term)">
            <label
              >{{ label('Type', 'Jenis')
              }}<select v-model="term.action" class="kc-control">
                <option value="category">{{ label('Category', 'Kategori') }}</option>
                <option value="tag">{{ label('Tag', 'Tag') }}</option>
              </select></label
            >
            <label
              >{{ label('Name', 'Nama')
              }}<input class="kc-control" v-model="term.name" maxlength="80" required
            /></label>
            <label
              >Slug<input
                class="kc-control"
                v-model="term.slug"
                maxlength="80"
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                required
            /></label>
            <button :disabled="busy" class="kc-button">{{ label('Add', 'Tambah') }}</button>
          </form>
          <form
            v-for="item in term.action === 'tag' ? desk.topics : desk.sections"
            :key="item.id"
            class="term"
            @submit.prevent="save(term.action, item)"
          >
            <label
              >{{ item.slug }}<input class="kc-control" v-model="item.name" maxlength="80" required
            /></label>
            <button :disabled="busy" class="kc-button kc-button--secondary">
              {{ label('Rename', 'Namakan semula') }}
            </button>
          </form>
        </section>
        <UserManagement v-if="section === 'users'" :language="language" />
        <section v-if="section === 'history'">
          <h2>{{ label('Recent activity', 'Aktiviti terkini') }}</h2>
          <article v-for="(entry, i) in desk.events" :key="i">
            <time :datetime="entry.at"
              >{{
                new Date(entry.at).toLocaleString(ms ? 'ms-MY' : 'en-GB', {
                  timeZone: 'Asia/Kuala_Lumpur',
                })
              }}
              MYT</time
            >
            <p>{{ entry.actor || 'Warkah' }} · {{ entry.action }} · {{ entry.subject }}</p>
          </article>
        </section>
      </template>
    </template>
  </main>
</template>
<style scoped>
main {
  min-width: 0;
  padding: 2.25rem 0;
  overflow-wrap: anywhere;
}
header,
nav,
fieldset,
.metrics,
.term {
  display: flex;
  gap: 1rem;
  align-items: center;
  flex-wrap: wrap;
}
header {
  justify-content: space-between;
  margin-bottom: 1.5rem;
}
h1,
h2 {
  font: 600 clamp(2.25rem, 5vw, 4rem) / 1.1 var(--kc-display);
  letter-spacing: -0.03em;
  margin: 0;
}
h2 {
  font-size: 2rem;
  margin-block: 1.5rem 1rem;
}
a {
  color: var(--kc-brand);
  text-underline-offset: 3px;
}
nav {
  border-block: 1px solid var(--kc-edge);
  gap: 0.5rem 1.25rem;
}
nav button {
  font: 600 0.95rem var(--kc-font);
  padding: 0.85rem 0;
  background: none;
  color: var(--kc-muted);
  border: 0;
  cursor: pointer;
}
nav [aria-current] {
  color: var(--kc-brand);
  box-shadow: inset 0 -3px var(--kc-brand);
}
.metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-block: 2rem;
  padding: 1.5rem;
  background: var(--kc-tint);
}
.metrics strong {
  display: block;
  font: 600 2.75rem var(--kc-display);
}
.analytics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2rem;
  align-items: start;
}
kc-bar-chart,
kc-line-chart {
  min-width: 0;
  width: 100%;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}
caption {
  text-align: left;
  margin-bottom: 0.5rem;
  color: var(--kc-muted);
}
td,
th {
  border-block-end: 1px solid var(--kc-edge);
  text-align: start;
  padding: 0.75rem 0.25rem;
}
td,
th:last-child {
  text-align: end;
}
article {
  padding-block: 1rem;
  border-bottom: 1px solid var(--kc-line);
}
article button,
small {
  margin-inline-end: 0.75rem;
}
form {
  display: grid;
  gap: 1rem;
  margin-block: 1rem;
  justify-items: start;
}
section > label,
form label {
  display: block;
  width: 100%;
  max-width: 34rem;
}
fieldset {
  border: 1px solid var(--kc-edge);
}
.term {
  align-items: end;
}
@media (max-width: 48rem) {
  .analytics {
    grid-template-columns: minmax(0, 1fr);
  }
  .metrics {
    padding: 1rem;
    grid-template-columns: 1fr;
  }
  .metrics strong {
    display: inline-block;
    min-width: 4rem;
    font-size: 1.875rem;
  }
  nav {
    gap: 0 0.75rem;
  }
}
</style>
