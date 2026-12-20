import { expect, test } from 'vitest'
import { frameOpacities, loopAt } from '@/lib/exercises/loop'

const tempo = { down: 2, hold: 1, up: 1 }

test.each([
  [0, 0, 'down'],
  [1, 0.5, 'down'],
  [2, 1, 'hold'],
  [2.9, 1, 'hold'],
  [3.5, 0.5, 'up'],
  [4, 0, 'down'],
  [6, 1, 'hold'],
])('at %d s the figure is %d into the move (%s)', (seconds, progress, phase) => {
  const now = loopAt(seconds, tempo)
  expect(now.progress).toBeCloseTo(progress)
  expect(now.phase).toBe(phase)
})

test('a tempo without a hold skips it', () =>
  expect(loopAt(2, { down: 2, hold: 0, up: 1 })).toEqual({ progress: 1, phase: 'up' }))

test('shows the first frame at rest and the last in the effort', () => {
  expect(frameOpacities(0, 2)).toEqual([1, 0])
  expect(frameOpacities(1, 2)).toEqual([1, 1])
  expect(frameOpacities(0.5, 3)).toEqual([0, 1, 0])
  expect(frameOpacities(0.7, 1)).toEqual([1])
})
