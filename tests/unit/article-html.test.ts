import { expect, it } from 'vitest'
import {
  articleImageUrls,
  hasArticleContent,
  sanitizeArticleHtml,
} from '../../server/lib/article-html'

const photo = '/api/images/edcd045d-cba1-46d9-bc3e-668bb5e93df2'
const other = '/api/images/edcd045d-cba1-46d9-bc3e-668bb5e93df3'

it('requires visible text or a retained image to publish', () => {
  for (const html of [
    '<p><br></p>',
    '<p>&nbsp;&#8203; &#8205;</p>',
    '<img src="data:missing">',
    '<a href="https://example.org" title="Empty link"></a>',
  ])
    expect(hasArticleContent(sanitizeArticleHtml(html))).toBe(false)
  for (const html of ['<p>ورقة</p>', '<p>&lt;hello&gt;</p>', '<img src="' + photo + '">']) {
    expect(hasArticleContent(sanitizeArticleHtml(html))).toBe(true)
  }
})

it('preserves editorial markup, safe links and image descriptions across repeated saves', () => {
  const body = `<h2>Pasar pagi</h2><blockquote><p><em>Sudah</em> buka.</p></blockquote>
<ol><li><strong>Tea</strong></li></ol><pre><code>&lt;p&gt;</code></pre>
<table><tr><th scope="row">Kopi</th><td>RM 2</td></tr></table>`
  const clean = sanitizeArticleHtml(`${body}
<a href="/cerita" target="_blank">Cerita</a><a href="https://example.org">Source</a>
<figure><img alt="Tea &amp; toast" title="Breakfast" src="${photo}"><figcaption>8 am</figcaption></figure>`)
  expect(clean).toContain(body)
  expect(clean).toContain('<a href="/cerita" rel="noopener noreferrer">Cerita</a>')
  expect(clean).toContain('href="https://example.org"')
  expect(clean).toContain(`<figure><img alt="Tea &amp; toast" title="Breakfast" src="${photo}"`)
  expect(clean).toContain('<figcaption>8 am</figcaption></figure>')
  expect(sanitizeArticleHtml(clean)).toBe(clean)
})

it('discards active content, foreign elements and unsafe attributes even when nested', () => {
  const clean =
    sanitizeArticleHtml(`<p style="color:red" onmouseover="bad()">Tea<script>bad()</script></p>
<svg><foreignObject><img src="${photo}"></foreignObject></svg>
<math><mtext><style>bad()</style></mtext></math>
<iframe srcdoc="bad()"><img src="${photo}"></iframe>
<template><img src="${photo}"></template>`)
  expect(clean.trim()).toBe('<p>Tea</p>')
})

it('keeps the text of dangerous links and drops unsafe image sources', () => {
  for (const url of [
    'javascript&colon;bad()',
    'java&#x09;script:bad()',
    'data:text/html,test',
    '//example.org',
    '/\\example.org',
    'https://user@example.org',
    'https:///example.org',
  ]) {
    expect(sanitizeArticleHtml(`<a href="${url}"><b>Tea</b></a><img src="${url}">`)).toBe(
      '<b>Tea</b>',
    )
  }
  for (const src of [
    'http://example.org/img',
    '/private',
    photo.toUpperCase(),
    `${photo}.png`,
    `${photo}?preview`,
    `${photo}/../x`,
    '',
  ]) {
    expect(sanitizeArticleHtml(`<img src="${src}" alt="x">`)).toBe('')
  }
})

it('restricts external images to HTTPS with lazy loading, no referrer and no alternate sources', () => {
  const clean = sanitizeArticleHtml(
    '<img src="https://example.org/photo" alt="" onerror="bad()" srcset="//other" loading="eager" referrerpolicy="unsafe-url">',
  )
  expect(clean).toBe(
    '<img src="https://example.org/photo" alt="" loading="lazy" referrerpolicy="no-referrer" />',
  )
})

it('counts only unique upload paths from image elements in the article', () => {
  const clean = sanitizeArticleHtml(`<p>${other}</p><a href="${other}">Open</a>
<code>&lt;img src="${other}"&gt;</code><img src="https://example.org${other}">
<img alt="${other}" src="${photo}"><img src="${photo}">`)
  expect(articleImageUrls(clean)).toEqual([photo])
  expect(articleImageUrls(clean + `<img src="${other}">`)).toEqual([photo, other])
})
