import type { Language } from './reading'

export function publicationDate(value: string, locale: Language) {
  return new Intl.DateTimeFormat(locale === 'ms' ? 'ms-MY' : 'en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kuala_Lumpur',
  }).format(new Date(value))
}
