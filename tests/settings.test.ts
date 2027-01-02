import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { routing } from '@/i18n/routing'
import { fetchSettings } from '@/lib/settings/fetch'
import { parseGeneral, parseTexts, readSettings } from '@/lib/settings/parse'
import { appTexts, withTexts } from '@/lib/settings/texts'
import { defaultSettings } from '@/lib/settings/types'

const messages = (locale: string) => JSON.parse(readFileSync(`messages/${locale}.json`, 'utf8'))
const at = (tree: Record<string, Record<string, string>>, key: string) => key.split('.').reduce<never>((node, part) => node[part], tree as never)

test.each(routing.locales)('every app text exists in %s and has no placeholders', (locale) => {
  for (const key of appTexts) expect(at(messages(locale), key), key).toMatch(/^[^{}<>]+$/)
})

describe('withTexts', () => {
  const original = { Home: { promo: 'Old', title: 'Today' }, App: { description: 'A' } }
  test('puts our texts in and leaves the original alone', () => {
    const changed = withTexts(original, { 'Home.promo': 'New' })
    expect(changed).toEqual({ Home: { promo: 'New', title: 'Today' }, App: { description: 'A' } })
    expect(original.Home.promo).toBe('Old')
  })
  test('without texts it is the original', () => {
    expect(withTexts(original, undefined)).toEqual(original)
    expect(withTexts(original, { 'Home.promo': '' })).toEqual(original)
  })
})

describe('what comes from the database', () => {
  test('nothing, or nonsense, gives the defaults', () => {
    for (const row of [null, {}, { default_rest_seconds: 'x', flags: 3, texts: [] }]) expect(readSettings(row)).toEqual(defaultSettings)
    expect(defaultSettings).toEqual({ defaultRestSeconds: 30, flags: { lessons: false, challenges: true, telegram: true, google: true, emailSignUp: false }, texts: {} })
  })
  test('known values are taken, unknown ones dropped', () => {
    expect(
      readSettings({
        default_rest_seconds: 45,
        flags: { lessons: true, challenges: 'no', other: true },
        texts: { uz: { 'Home.promo': 'Yangi', 'Home.dayOf': '{day}' }, de: { 'Home.promo': 'Neu' } },
      }),
    ).toEqual({ defaultRestSeconds: 45, flags: { lessons: true, challenges: true, telegram: true, google: true, emailSignUp: false }, texts: { uz: { 'Home.promo': 'Yangi' } } })
  })
})

describe('what admins send', () => {
  test('rest and flags', () => {
    const good = { defaultRestSeconds: 0, flags: { lessons: true, challenges: false, telegram: true, google: false, emailSignUp: false } }
    expect(parseGeneral(good)).toEqual(good)
    for (const rest of [-1, 301, 1.5, '30', null]) expect(parseGeneral({ ...good, defaultRestSeconds: rest })).toBeNull()
    expect(parseGeneral({ ...good, flags: { lessons: 'yes', challenges: true } })).toBeNull()
    expect(parseGeneral({ defaultRestSeconds: 30, flags: { lessons: true } })).toBeNull()
  })
  test('texts are trimmed, and empty ones left out', () => {
    expect(parseTexts({ uz: { 'Home.promo': '  Yangi ' }, ru: { 'Home.promo': '  ' } })).toEqual({ uz: { 'Home.promo': 'Yangi' } })
    expect(parseTexts({})).toEqual({})
  })
  test.each(['Hi {name}', '}', '<b>x</b>', 'x'.repeat(301), 5])('refuses %j', (text) => {
    expect(parseTexts({ en: { 'Home.promo': text } })).toBeNull()
  })
  test('refuses languages and texts we do not have', () => {
    expect(parseTexts({ de: { 'Home.promo': 'x' } })).toBeNull()
    expect(parseTexts({ en: { 'Home.dayOf': 'x' } })).toBeNull()
    expect(parseTexts(null)).toBeNull()
  })
})

describe('fetchSettings', () => {
  const config = { url: 'https://db.test', key: 'k' }
  const row = { default_rest_seconds: 45, flags: {}, texts: {} }
  const ok = () => new Response(JSON.stringify([row]), { status: 200, headers: { 'content-type': 'application/json' } })

  test('reads the row', async () => {
    expect((await fetchSettings(config, async () => ok())).defaultRestSeconds).toBe(45)
  })
  test('tries again after a dropped connection', async () => {
    let calls = 0
    const flaky = async () => {
      calls += 1
      if (calls === 1) throw new TypeError('fetch failed')
      return ok()
    }
    expect((await fetchSettings(config, flaky)).defaultRestSeconds).toBe(45)
  })
  test('a database that never answers cannot hold a page up: the built-in settings come instead', async () => {
    const silent: typeof fetch = (_, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)))
    const started = Date.now()
    expect(await fetchSettings(config, silent, 30)).toEqual(defaultSettings)
    expect(Date.now() - started).toBeLessThan(1000)
  }, 2000)
  test('errors give the built-in settings', async () => {
    expect(await fetchSettings(config, async () => new Response('{}', { status: 503 }))).toEqual(defaultSettings)
    expect(await fetchSettings(null)).toEqual(defaultSettings)
  })
})
