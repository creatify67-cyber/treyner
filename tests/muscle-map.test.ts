import { BACK_MUSCLES, FRONT_MUSCLES } from 'body-muscles'
import { expect, test } from 'vitest'
import { muscles } from '@/lib/import/types'
import { bodyState, muscleForRegion, regionsFor } from '@/lib/muscle-map'

const allRegions = new Set([...FRONT_MUSCLES, ...BACK_MUSCLES].map((region) => region.id))

test('every muscle maps to regions that exist; only the rotator cuff has none to draw', () => {
  for (const muscle of muscles) {
    const regions = regionsFor(muscle)
    for (const region of regions) expect(allRegions, `${muscle}: ${region}`).toContain(region)
    if (muscle === 'rotator-cuff') expect(regions).toEqual([])
    else expect(regions.length, muscle).toBeGreaterThan(0)
  }
})

test('both sides of the body are drawn', () => {
  for (const muscle of muscles) {
    const regions = regionsFor(muscle)
    expect(regions.filter((region) => region.endsWith('-left')).length, muscle).toBe(
      regions.filter((region) => region.endsWith('-right')).length,
    )
  }
})

test('a region belongs to one muscle only, and finds its way back', () => {
  const seen = new Map<string, string>()
  for (const muscle of muscles) {
    for (const region of regionsFor(muscle)) {
      expect(seen.get(region), region).toBeUndefined()
      seen.set(region, muscle)
      expect(muscleForRegion(region)).toBe(muscle)
    }
  }
  expect(muscleForRegion('head')).toBeNull()
  expect(muscleForRegion('knee-left')).toBeNull()
})

test('main muscles are strong, helpers light, and a muscle in both lists counts as main', () => {
  const state = bodyState(['chest', 'triceps'], ['triceps', 'front-delts'])
  expect(state['chest-upper-left']).toEqual({ intensity: 8, selected: false })
  expect(state['triceps-long-right']).toEqual({ intensity: 8, selected: false })
  expect(state['shoulder-front-left']).toEqual({ intensity: 3, selected: false })
  expect(state['biceps-left']).toBeUndefined()
})

test('a chosen muscle is marked selected', () => {
  const state = bodyState([], [], 'biceps')
  expect(state['biceps-left']).toEqual({ intensity: 0, selected: true })
})
