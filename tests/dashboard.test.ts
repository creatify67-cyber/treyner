import { expect, test } from 'vitest'
import { barScale } from '@/lib/dashboard/scale'

test.each([
  [[], [0, 1]],
  [[0, 0], [0, 1]],
  [[1, 0], [0, 1]],
  [[3], [0, 1, 2, 3]],
  [[7, 2], [0, 2, 4, 6, 8]],
  [[1234, 5], [0, 500, 1000, 1500]],
])('%j gets the ticks %j: whole numbers, from zero to above the highest', (values, ticks) => {
  const scale = barScale(values)
  expect(scale.ticks).toEqual(ticks)
  expect(scale.high).toBe(ticks.at(-1))
})
