import { describe, expect, test } from 'vitest'
import { fromTashkent, tashkentDay, tashkentTime, toTashkent } from '@/lib/tashkent'
import { toCsv } from '@/lib/users/csv'

describe('toCsv', () => {
  const body = (rows: string[][]) => toCsv(rows).replace(/^\uFEFF/, '')

  test('starts with a mark, so spreadsheets read Uzbek and Russian letters', () => {
    expect(toCsv([['oʻ', 'я']])).toBe('\uFEFFoʻ,я\r\n')
  })
  test('quotes commas, quotes and line breaks', () => {
    expect(body([['a,b', 'say "hi"', 'one\ntwo', 'plain']])).toBe('"a,b","say ""hi""","one\ntwo",plain\r\n')
  })
  test.each(['=1+1', '+7', '-2', '@sum', '\tx', '\rx'])('a cell that starts with %j is only text', (cell) => {
    expect(body([[cell]]).replaceAll('"', '')).toBe(`'${cell}\r\n`)
  })
  test('a formula with a quote stays one cell', () => {
    expect(body([['=HYPERLINK("http://evil.test")', 'x']])).toBe(`"'=HYPERLINK(""http://evil.test"")",x\r\n`)
  })
})

describe('Tashkent time', () => {
  test('is five hours ahead of UTC all year', () => {
    expect(toTashkent('2026-12-21T20:30:00.000Z')).toBe('2026-12-22T01:30')
    expect(toTashkent('2026-07-01T00:00:00+00:00')).toBe('2026-07-01T05:00')
    expect([tashkentDay('2026-12-31T19:00:00Z'), tashkentTime('2026-12-31T19:00:00Z')]).toEqual(['2027-01-01', '00:00'])
  })
  test('goes back to an exact moment', () => {
    expect(fromTashkent('2026-12-22T01:30')).toBe('2026-12-21T20:30:00.000Z')
  })
  test.each(['', '2026-12-22', '2026-02-30T10:00', '2026-12-22T25:00', 'today'])('refuses %j', (value) => {
    expect(fromTashkent(value)).toBeNull()
  })
})
