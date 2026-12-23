export type Language = 'en' | 'ms'
export type Mode = 'suria' | 'purnama'

export function readingPreferences(
  language: unknown,
  mode: unknown,
): {
  language: Language
  mode: Mode
} {
  return {
    language: language === 'ms' ? 'ms' : 'en',
    mode: mode === 'purnama' ? 'purnama' : 'suria',
  }
}
