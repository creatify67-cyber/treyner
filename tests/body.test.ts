import { describe, expect, test } from 'vitest'
import { parseBodyEntries, parseMeasure } from '@/lib/body/parse'
import { adopt, mergeBody } from '@/lib/body/rules'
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
