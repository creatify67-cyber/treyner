import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

type Tree = { [key: string]: string | Tree }

const load = (locale: string): Tree =>
  JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))

const flatten = (tree: Tree, prefix = ''): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]): [string, string][] =>
    typeof value === 'string'
      ? [[prefix + key, value]]
      : flatten(value, `${prefix}${key}.`),
  )

const keys = (locale: string) => flatten(load(locale)).map(([key]) => key).sort()

test.each(['ru', 'en'])('%s has exactly the uz keys', (locale) => {
  expect(keys(locale)).toEqual(keys('uz'))
})

test.each(['uz', 'ru', 'en'])('%s has no empty text', (locale) => {
  const empty = flatten(load(locale)).filter(([, text]) => text.trim() === '')
  expect(empty).toEqual([])
})

test('Uzbek uses the letters oʻ and gʻ, not a plain apostrophe', () => {
  const wrong = flatten(load('uz')).filter(([, text]) => /[og]['‘’`]/i.test(text))
  expect(wrong).toEqual([])
})
