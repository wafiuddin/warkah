import { expect, it } from 'vitest'
import { readingPreferences } from '../../app/utils/reading'

it('chooses English and Suria for a new reader', () => {
  expect(readingPreferences(undefined, undefined)).toEqual({ language: 'en', mode: 'suria' })
})

it('accepts only supported language and mode cookies independently', () => {
  expect(readingPreferences('ms', 'purnama')).toEqual({ language: 'ms', mode: 'purnama' })
  expect(readingPreferences('ms', 'dark')).toEqual({ language: 'ms', mode: 'suria' })
  expect(readingPreferences(['en'], 'purnama')).toEqual({ language: 'en', mode: 'purnama' })
})
