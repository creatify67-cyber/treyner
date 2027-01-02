import { afterAll, beforeAll, expect, test } from 'vitest'
import { publishedExercise } from './content-helpers'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, other: string, exercise: string
const today = new Date().toISOString().slice(0, 10)
const long = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10)

type Shared = { daysPerWeek: number | null; workouts: { day: string; minutes: number }[]; exercises: { day: string; main: string[] }[] } | null
const read = async (code: string, who: string | null = null, since = '2020-01-01') =>
  (await t.as(who, (db) => one<{ s: Shared }>(db, 'select public.shared_training($1, $2) as s', [code, since]).catch(() => ({ s: null })))).s
const link = async (who: string) => (await t.as(who, (db) => one<{ c: string }>(db, 'select public.create_training_link() as c'))).c
const train = (who: string, day: string) =>
  t.as(who, (db) =>
    db.query('select public.save_workout_log($1::jsonb)', [
      JSON.stringify({
        id: crypto.randomUUID(), title: 'Push', startedAt: `${day}T06:00:00Z`, localDate: day, durationSeconds: 1230, kcal: 100,
        exercises: [{ position: 0, exerciseId: exercise, repsDone: 10 }, { position: 1, exerciseId: exercise, skipped: true }],
      }),
    ]),
  )

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  other = await t.makeUser('user')
  exercise = await publishedExercise(t, await t.makeUser('editor'))
  await train(user, today)
  await train(user, long)
  await train(other, today)
})
afterAll(() => t?.close())

test('a code opens only its owner’s days and muscles, without skipped exercises or old days', async () => {
  const shared = await read(await link(user))
  expect(shared?.workouts).toEqual([{ day: today, minutes: 21 }])
  expect(shared?.exercises).toHaveLength(1)
  expect(shared?.exercises[0].main.length).toBeGreaterThan(0)
  expect(Object.keys(shared ?? {}).sort()).toEqual(['daysPerWeek', 'exercises', 'workouts'])
})

test('a wrong or empty code opens nothing', async () => {
  for (const code of ['', 'x', '0'.repeat(64)]) expect(await read(code)).toBeNull()
})

test('a new code ends the old one, and switching off ends both', async () => {
  const first = await link(user)
  const second = await link(user)
  expect(first).not.toBe(second)
  expect(await read(first)).toBeNull()
  expect(await read(second)).not.toBeNull()
  await t.as(other, (db) => db.query('delete from public.training_links where user_id = $1', [user]))
  expect(await read(second)).not.toBeNull()
  await t.as(user, (db) => db.query('delete from public.training_links where user_id = $1', [user]))
  expect(await read(second)).toBeNull()
})

test('a disabled account shares nothing', async () => {
  const code = await link(other)
  await t.admin.query('update public.account_flags set disabled = true where user_id = $1', [other])
  expect(await read(code)).toBeNull()
})

test('visitors cannot make a link, and nobody reads the stored fingerprint', async () => {
  await expect(t.as(null, (db) => db.query('select public.create_training_link()'))).rejects.toThrow(/permission denied/)
  await expect(t.as(user, (db) => db.query('select code_hash from public.training_links'))).rejects.toThrow(/permission denied/)
  await expect(t.as(user, (db) => db.query("insert into public.training_links (user_id, code_hash) values ($1, 'x')", [user]))).rejects.toThrow(/permission denied/)
})
