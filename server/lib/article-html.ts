import sanitizeHtml from 'sanitize-html'

const uploadPath = /^\/api\/images\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

function safeUrl(value: string, image = false) {
  if (/[\s\\\p{Cc}]/u.test(value)) return false
  if (!image && /^(?:\/(?!\/)|#|mailto:)/i.test(value)) return true
  if (!/^https?:\/\/[^/]/i.test(value)) return false
  const url = URL.parse(value)
  return !!url && !url.username && !url.password && (!image || url.protocol === 'https:')
}

function cleanArticle(input: string, uploads?: Set<string>) {
  return sanitizeHtml(input, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, 'del', 'ins', 'img'],
    nonTextTags: [
      'script',
      'style',
      'textarea',
      'option',
      'xmp',
      'iframe',
      'noscript',
      'template',
      'object',
      'svg',
      'math',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      img: ['src', 'alt', 'title', 'loading', 'referrerpolicy'],
      th: ['scope', 'colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      ol: ['start'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
      img: sanitizeHtml.simpleTransform('img', { loading: 'lazy', referrerpolicy: 'no-referrer' }),
    },
    exclusiveFilter({ tag, attribs: { href, src } }) {
      if (tag === 'a' && (!href || !safeUrl(href))) return 'excludeTag'
      if (tag !== 'img') return false
      if (!src) return true
      if (!uploadPath.test(src)) return !safeUrl(src, true)
      uploads?.add(src)
      return false
    },
  })
}

export function sanitizeArticleHtml(input: string): string {
  return cleanArticle(input)
}

export function hasArticleContent(sanitizedHtml: string): boolean {
  // Empty editor paragraphs and formatting are invisible. A photo can stand alone.
  const content = sanitizeHtml(sanitizedHtml, { allowedTags: ['img'], allowedAttributes: {} })
  return /[^\s\p{Cf}]/u.test(content)
}

export function articleImageUrls(sanitizedHtml: string): string[] {
  const uploads = new Set<string>()
  cleanArticle(sanitizedHtml, uploads)
  return [...uploads]
}
