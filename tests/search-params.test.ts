import { expect, test } from 'vitest'
import { oneOf, pageParam, textParams } from '@/lib/search-params'

test.each([
  ['3', 3],
  [undefined, 1],
  ['0', 1],
  ['-2', 1],
  ['abc', 1],
  ['1e9', 1],
  ['99999999', 1],
])('page %s is %i', (value, page) => expect(pageParam(value)).toBe(page))

test('ignores repeated and empty values', () =>
  expect(textParams({ q: 'plank', status: ['draft', 'published'], muscle: '', tab: undefined })).toEqual({ q: 'plank' }))

test('only accepts listed values', () => {
  expect(oneOf(['draft', 'published'], 'draft')).toBe('draft')
  expect(oneOf(['draft', 'published'], 'deleted')).toBeUndefined()
})
