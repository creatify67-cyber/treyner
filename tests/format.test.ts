import { describe, expect, test } from 'vitest'
import { formatFor } from '@/i18n/format'

// Chrome has no Uzbek dates, numbers or lists, so ours are our own. Node does have them, from CLDR,
// which makes it the judge here.
const uz = formatFor('uz')
const year = Array.from({ length: 365 }, (_, index) => new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10))
const intl = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('uz', { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`))

describe('Uzbek matches CLDR', () => {
  test('dates, every day of a year', () => {
    for (const day of year) {
      expect(uz.day(day, 'long')).toBe(intl(day, { dateStyle: 'long' }))
      expect(uz.day(day, 'full')).toBe(intl(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))
      expect(uz.day(day, 'month')).toBe(intl(day, { month: 'short' }))
      expect(uz.day(day, 'weekday')).toBe(intl(day, { weekday: 'short' }))
    }
  })
  test('numbers', () => {
    for (const value of [0, 0.5, 72.55, 999, 1401.5, 123456.7]) {
      expect(uz.number(value)).toBe(new Intl.NumberFormat('uz').format(value))
      expect(uz.number(value, { maximumFractionDigits: 0 })).toBe(new Intl.NumberFormat('uz', { maximumFractionDigits: 0 }).format(value))
    }
  })
  test('lists', () => {
    for (const items of [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd']]) {
      expect(uz.list(items)).toBe(new Intl.ListFormat('uz').format(items))
    }
  })
})

test('Russian and English use the usual formats', () => {
  expect(formatFor('en').day('2026-12-21', 'full')).toBe('Monday, December 21, 2026')
  expect(formatFor('ru').day('2026-12-21', 'long')).toBe('21 декабря 2026 г.')
  expect(formatFor('en').number(1401.5)).toBe('1,401.5')
  expect(formatFor('ru').list(['a', 'b'])).toBe('a и b')
})
