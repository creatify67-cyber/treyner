import { expect, test } from 'vitest'
import { buildLog } from '@/lib/logs/build'
import { parseWorkoutLogs } from '@/lib/logs/parse'
import { logsToUpload } from '@/lib/logs/upload-rules'
import { GUEST, type LocalLog, type WorkoutLog } from '@/lib/logs/types'
import { reduce, start, type PlayerItem } from '@/lib/player/machine'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const log = (over: Partial<LocalLog> = {}): LocalLog => ({
  id: uuid(1),
  workoutId: uuid(9),
  title: 'Morning',
  startedAt: '2026-12-21T04:00:00.000Z',
  localDate: '2026-12-21',
  durationSeconds: 300,
  kcal: 25.5,
  exercises: [{ position: 0, exerciseId: uuid(5), repsDone: 10, secondsDone: null, skipped: false }],
  owner: 'user-a',
  synced: false,
  ...over,
})

test("guest logs are adopted by the account that signs in; another account's logs are never uploaded", () => {
  const mine = log({ id: uuid(1) })
  const guest = log({ id: uuid(2), owner: GUEST })
  const other = log({ id: uuid(3), owner: 'user-b' })
  expect(logsToUpload([mine, guest, other], 'user-a').map((item) => item.id)).toEqual([uuid(1), uuid(2)])
  expect(logsToUpload([mine, guest, other], 'user-b').map((item) => item.id)).toEqual([uuid(2), uuid(3)])
})

test('a log already synced is not sent again', () => {
  expect(logsToUpload([log({ synced: true })], 'user-a')).toEqual([])
})

const items: PlayerItem[] = [
  { exerciseId: uuid(5), reps: null, seconds: 30, restSeconds: 0, met: 8, tempo: { down: 1, hold: 1, up: 1 } },
  { exerciseId: uuid(6), reps: 12, seconds: null, restSeconds: 0, met: null, tempo: { down: 1, hold: 1, up: 1 } },
]

test('a finished workout becomes a log with the phone\'s own day and what was done', () => {
  const begun = Date.parse('2026-12-20T19:30:00Z') // 00:30 on the 21st in Tashkent
  let state = start(items, begun)
  state = reduce(state, { type: 'tick', now: begun + 40_000 })
  state = reduce(state, { type: 'done', now: begun + 60_000 })
  const built = buildLog({ workout: { id: uuid(9), title: 'Morning' }, player: state, logId: uuid(1), timeZone: 'Asia/Tashkent' })
  expect(built).toEqual({
    id: uuid(1),
    workoutId: uuid(9),
    title: 'Morning',
    startedAt: '2026-12-20T19:30:00.000Z',
    localDate: '2026-12-21',
    durationSeconds: 60,
    kcal: expect.any(Number),
    exercises: [
      { position: 0, exerciseId: uuid(5), repsDone: null, secondsDone: 30, skipped: false },
      { position: 1, exerciseId: uuid(6), repsDone: 12, secondsDone: null, skipped: false },
    ],
  })
  expect(built.kcal).toBeGreaterThan(0)
})

test('a workout left open for days still fits the limits of a log', () => {
  const begun = Date.parse('2026-12-20T08:00:00Z')
  let state = start([items[1]], begun)
  state = reduce(state, { type: 'done', now: begun + 5 * 86_400_000 })
  const built = buildLog({ workout: { id: uuid(9), title: 'x' }, player: state, logId: uuid(1) })
  expect(built.durationSeconds).toBe(86_400)
  expect(built.kcal).toBeLessThan(10_000)
})

test('the server accepts complete logs and refuses anything odd', () => {
  const good: WorkoutLog = { ...log() }
  delete (good as Partial<LocalLog>).owner
  delete (good as Partial<LocalLog>).synced
  expect(parseWorkoutLogs([good])).toEqual([good])
  const bad: unknown[] = [
    { ...good, id: 'x' },
    { ...good, title: '' },
    { ...good, startedAt: 'yesterday' },
    { ...good, localDate: '21.12.2026' },
    { ...good, durationSeconds: -1 },
    { ...good, kcal: 10_000 },
    { ...good, exercises: [{ ...good.exercises[0], position: 100 }] },
    { ...good, exercises: [{ ...good.exercises[0], exerciseId: 'nope' }] },
    { ...good, exercises: [{ ...good.exercises[0], skipped: 'no' }] },
  ]
  for (const item of bad) expect(parseWorkoutLogs([item]), JSON.stringify(item)).toBeNull()
  expect(parseWorkoutLogs(Array(51).fill(good))).toBeNull()
  expect(parseWorkoutLogs([{ ...good, owner: 'someone' }])).toEqual([good])
})
