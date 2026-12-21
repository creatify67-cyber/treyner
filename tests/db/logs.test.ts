import { afterAll, beforeAll, expect, test } from 'vitest'
import { draftWorkout, publishedExercise } from './content-helpers'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, other: string, editor: string, exercise: string, workout: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  other = await t.makeUser('user')
  editor = await t.makeUser('editor')
  exercise = await publishedExercise(t, editor)
  workout = await draftWorkout(t, editor, [{ exercise, seconds: 30 }])
})
afterAll(() => t?.close())

const log = (over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  workoutId: workout,
  title: 'Morning',
  startedAt: '2026-12-21T04:00:00Z',
  localDate: '2026-12-21',
  durationSeconds: 300,
  kcal: 25.5,
  exercises: [
    { position: 0, exerciseId: exercise, secondsDone: 30, repsDone: null, skipped: false },
    { position: 1, exerciseId: exercise, secondsDone: 0, repsDone: null, skipped: true },
  ],
  ...over,
})

const save = (who: string | null, value: unknown) =>
  t.as(who, async (db) => (await one<{ saved: boolean }>(db, 'select public.save_workout_log($1::jsonb) as saved', [JSON.stringify(value)])).saved)

const count = async (sql: string, params: unknown[]) => Number((await one<{ n: string }>(t.admin, sql, params)).n)

test('a user saves their own log once, even when it is sent twice', async () => {
  const entry = log()
  expect(await save(user, entry)).toBe(true)
  expect(await save(user, entry)).toBe(false)
  expect(await count('select count(*) as n from workout_logs where id = $1', [entry.id])).toBe(1)
  expect(await count('select count(*) as n from exercise_logs where workout_log_id = $1', [entry.id])).toBe(2)
  const row = await t.as(user, (db) =>
    one(db, 'select user_id, title, local_date::text, duration_seconds, kcal::float from workout_logs where id = $1', [entry.id]),
  )
  expect(row).toEqual({ user_id: user, title: 'Morning', local_date: '2026-12-21', duration_seconds: 300, kcal: 25.5 })
})

test('a user can neither read nor write another user\'s logs', async () => {
  const entry = log()
  await save(user, entry)
  const seen = await t.as(other, async (db) => ({
    logs: (await db.query('select 1 from workout_logs where id = $1', [entry.id])).rows.length,
    exercises: (await db.query('select 1 from exercise_logs where workout_log_id = $1', [entry.id])).rows.length,
  }))
  expect(seen).toEqual({ logs: 0, exercises: 0 })
  // Nobody may change or remove a finished workout, not even its owner.
  for (const who of [other, user]) {
    await expect(t.as(who, (db) => db.query('update workout_logs set kcal = 999 where id = $1', [entry.id]))).rejects.toThrow(/permission denied/)
    await expect(t.as(who, (db) => db.query('delete from workout_logs where id = $1', [entry.id]))).rejects.toThrow(/permission denied/)
  }
  await expect(
    t.as(other, (db) =>
      db.query('insert into exercise_logs (workout_log_id, position, exercise_id, skipped) values ($1, 5, $2, false)', [entry.id, exercise]),
    ),
  ).rejects.toThrow(/row-level security|permission denied/)
  expect(await count('select count(*) as n from workout_logs where id = $1 and kcal = 25.5', [entry.id])).toBe(1)
})

test('the same id sent by another user does not touch the first user\'s log', async () => {
  const entry = log()
  await save(user, entry)
  expect(await save(other, { ...entry, title: 'Stolen' })).toBe(false)
  expect((await one<{ title: string }>(t.admin, 'select title from workout_logs where id = $1', [entry.id])).title).toBe('Morning')
})

test('a log cannot be saved for someone else by setting user_id', async () => {
  const entry = log({ userId: other })
  await save(user, entry)
  expect((await one<{ user_id: string }>(t.admin, 'select user_id from workout_logs where id = $1', [entry.id])).user_id).toBe(user)
  await expect(
    t.as(user, (db) =>
      db.query(
        "insert into workout_logs (id, user_id, title, started_at, local_date, duration_seconds, kcal) values ($1, $2, 'x', now(), current_date, 1, 0)",
        [crypto.randomUUID(), other],
      ),
    ),
  ).rejects.toThrow(/row-level security|permission denied/)
})

test('visitors cannot save logs', async () => {
  await expect(save(null, log())).rejects.toThrow(/permission denied/)
})

test('a broken log is refused whole', async () => {
  const entry = log({ exercises: [{ position: 0, exerciseId: crypto.randomUUID(), secondsDone: 30, skipped: false }] })
  await expect(save(user, entry)).rejects.toThrow()
  expect(await count('select count(*) as n from workout_logs where id = $1', [entry.id])).toBe(0)
  await expect(save(user, log({ durationSeconds: -5 }))).rejects.toThrow(/check constraint/)
  for (const localDate of ['yesterday', '21.12.2026', '2026-12-25']) {
    await expect(save(user, log({ localDate }))).rejects.toThrow(/bad_local_date|check constraint/)
  }
})

test('a log keeps its title after the workout is deleted', async () => {
  const gone = await draftWorkout(t, editor, [{ exercise, seconds: 30 }])
  const entry = log({ workoutId: gone })
  await save(user, entry)
  await t.admin.query('delete from workouts where id = $1', [gone])
  expect(await t.as(user, (db) => one(db, 'select workout_id, title from workout_logs where id = $1', [entry.id]))).toEqual({
    workout_id: null,
    title: 'Morning',
  })
})
