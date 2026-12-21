import { describe, expect, test } from 'vitest'
import { chartScale } from '@/lib/progress/chart'

const point = (day: string, value: number) => ({ day, value })

describe('chart scale', () => {
  test('round steps around the values, with room at both ends', () => {
    const scale = chartScale([point('2026-12-01', 72.4), point('2026-12-20', 74.1)], '2026-12-01', '2026-12-21')
    expect(scale.ticks).toEqual([72, 73, 74, 75])
    expect(scale.y(72)).toBe(0)
    expect(scale.y(75)).toBe(1)
    expect(scale.y(73.5)).toBeCloseTo(0.5)
  })
  test('small changes keep small steps, without the dust of adding decimals', () => {
    const { ticks } = chartScale([point('2026-12-01', 72.1), point('2026-12-20', 72.6)], '2026-12-01', '2026-12-21')
    expect(ticks).toEqual([72, 72.2, 72.4, 72.6])
  })
  test('one value, or the same value all along, sits in the middle', () => {
    const scale = chartScale([point('2026-12-01', 72.5)], '2026-12-01', '2026-12-01')
    expect(scale.ticks).toEqual([72, 72.5, 73])
    expect(scale.y(72.5)).toBeCloseTo(0.5)
    expect(scale.x('2026-12-01')).toBe(1)
  })
  test('never more than six steps, over any spread', () => {
    for (const spread of [0.1, 0.7, 1.9, 4.2, 9, 23, 61, 140, 300]) {
      const { ticks, low, high } = chartScale([point('2026-01-01', 50), point('2026-02-01', 50 + spread)], '2026-01-01', '2026-02-01')
      expect(ticks.length).toBeGreaterThanOrEqual(3)
      expect(ticks.length).toBeLessThanOrEqual(6)
      expect(low).toBeLessThanOrEqual(50)
      expect(high).toBeGreaterThanOrEqual(50 + spread)
    }
  })
  test('days stand at their date, not at their place in the list', () => {
    const scale = chartScale([point('2026-12-01', 70), point('2026-12-02', 71), point('2026-12-11', 72)], '2026-12-01', '2026-12-11')
    expect([scale.x('2026-12-01'), scale.x('2026-12-02'), scale.x('2026-12-11')]).toEqual([0, 0.1, 1])
  })
})
