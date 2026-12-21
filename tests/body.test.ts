import { describe, expect, test } from 'vitest'
import { parseBodyEntries, parseMeasure } from '@/lib/body/parse'
import { adopt, mergeBody, newestWeight } from '@/lib/body/rules'
import { editTime } from '@/lib/merge'
import type { BodyEntry, LocalBody } from '@/lib/body/types'

const entry = (over: Partial<BodyEntry> = {}): BodyEntry => ({
  date: '2026-12-21',
  editedAt: '2026-12-21T06:00:00.000Z',
  weightKg: 72.5,
  waistCm: null,
  chestCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
  ...over,
})
const local = (over: Partial<LocalBody> = {}): LocalBody => ({ ...entry(), owner: 'user-a', synced: false, ...over })

describe('typing a measurement', () => {
  test.each([
    ['72,5', 72.5],
    ['72.5', 72.5],
    ['  72,55 ', 72.55],
    ['72', 72],
    ['400', 400],
    ['', null],
    ['   ', null],
  ])('weight %j is %j', (text, value) => {
    expect(parseMeasure('weightKg', text)).toBe(value)
  })
  test.each(['7', '725', '19,9', '400,1', 'abc', '72,5,1', '7 2', '-72', '1e2', '72kg'])('weight %j is refused', (text) => {
    expect(parseMeasure('weightKg', text)).toBe('invalid')
  })
  test('centimetres have their own limits and one decimal', () => {
    expect(parseMeasure('waistCm', '80,5')).toBe(80.5)
    expect(parseMeasure('armCm', '35')).toBe(35)
    expect(parseMeasure('armCm', '9')).toBe('invalid')
    expect(parseMeasure('waistCm', '301')).toBe('invalid')
    expect(parseMeasure('waistCm', '80,55')).toBe('invalid')
  })
})

describe('what the server takes', () => {
  test('complete entries, without anything extra', () => {
    expect(parseBodyEntries([{ ...local() }])).toEqual([entry()])
    expect(parseBodyEntries([entry({ weightKg: null })])).toEqual([entry({ weightKg: null })])
  })
  test('odd entries are left out, so one cannot hold back the others', () => {
    const bad = [
      entry({ date: '21.12.2026' }),
      entry({ date: '2026-02-30' }),
      entry({ editedAt: 'now' }),
      entry({ weightKg: 7 }),
      { ...entry(), weightKg: '72.5' },
      { ...entry(), waistCm: undefined },
      null,
    ]
    for (const item of bad) expect(parseBodyEntries([item, entry()]), JSON.stringify(item)).toEqual([entry()])
  })
  test('not a list, or far too many', () => {
    expect(parseBodyEntries('x')).toBeNull()
    expect(parseBodyEntries(Array(51).fill(entry()))).toBeNull()
  })
})

describe('the account and the phone together', () => {
  test('an unsent phone entry wins; a sent one only fills a gap', () => {
    const account = [entry({ date: '2026-12-19', weightKg: 73 }), entry({ date: '2026-12-20', weightKg: 74 })]
    const phone = [
      local({ date: '2026-12-19', weightKg: 70 }),
      local({ date: '2026-12-20', weightKg: 60, synced: true }),
      local({ date: '2026-12-21', weightKg: 72, synced: true }),
    ]
    expect(mergeBody(account, phone).map(({ date, weightKg, waiting }) => [date, weightKg, waiting])).toEqual([
      ['2026-12-21', 72, false],
      ['2026-12-20', 74, false],
      ['2026-12-19', 70, true],
    ])
  })
  test('the newer edit wins: a sent one shows until the page has it, an older unsent one does not', () => {
    const later = '2026-12-21T07:00:00.000Z'
    const shown = (account: BodyEntry, phone: LocalBody) => mergeBody([account], [phone]).map(({ weightKg, waiting }) => [weightKg, waiting])
    expect(shown(entry(), local({ weightKg: 71, synced: true, editedAt: later }))).toEqual([[71, false]])
    expect(shown(entry({ editedAt: later }), local({ weightKg: 71 }))).toEqual([[72.5, false]])
    // The database writes the same moment in its own way.
    expect(shown(entry({ editedAt: '2026-12-21T06:00:00+00:00' }), local({ weightKg: 71 }))).toEqual([[71, true]])
  })
  test('a cleared day is not listed, also when it was cleared on the phone and not sent yet', () => {
    const cleared = { weightKg: null }
    expect(mergeBody([entry(cleared)], [])).toEqual([])
    expect(mergeBody([entry()], [local(cleared)])).toEqual([])
    expect(mergeBody([entry(cleared)], [local({ synced: true })])).toEqual([])
  })
})

describe("a guest's entry moves into the account", () => {
  const guest = local({ owner: 'guest', weightKg: 80, editedAt: '2026-12-21T08:00:00.000Z' })
  test('as an entry still to be sent', () => {
    expect(adopt(guest, undefined, 'user-a')).toEqual({ ...guest, owner: 'user-a', synced: false })
  })
  test('unless the account has a newer one on this phone', () => {
    const newer = local({ editedAt: '2026-12-21T09:00:00.000Z' })
    expect(adopt(guest, newer, 'user-a')).toEqual(newer)
    const older = local({ editedAt: '2026-12-21T07:00:00.000Z', synced: true })
    expect(adopt(guest, older, 'user-a')).toEqual({ ...guest, owner: 'user-a', synced: false })
  })
})

test('an edit is always later than the one it replaces, also on a phone with a slow clock', () => {
  const now = Date.parse('2026-12-21T05:00:00.000Z')
  expect(editTime(now)).toBe('2026-12-21T05:00:00.000Z')
  expect(editTime(now, entry())).toBe('2026-12-21T06:00:00.001Z')
  expect(editTime(now, entry({ editedAt: '2026-12-20T06:00:00.000Z' }))).toBe('2026-12-21T05:00:00.000Z')
})

test('the newest weight skips days with only measurements', () => {
  const days = [entry({ weightKg: null, waistCm: 80 }), entry({ date: '2026-12-19', weightKg: 73 }), entry({ date: '2026-12-18', weightKg: 74 })]
  expect(newestWeight(days)?.weightKg).toBe(73)
  expect(newestWeight([])).toBeNull()
})
