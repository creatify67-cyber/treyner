import { afterAll, beforeAll, expect, test } from 'vitest'
import { draftWorkout, publishedExercise } from './content-helpers'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, admin: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  editor = await t.makeUser('editor')
  admin = await t.makeUser('admin')
})
afterAll(() => t?.close())

const publish = (id: string) =>
  t.as(editor, (db) => db.query("update workouts set status = 'published' where id = $1", [id]))
const statusOf = async (id: string) =>
  (await one<{ status: string }>(t.admin, 'select status from workouts where id = $1', [id])).status
const seen = (who: string | null, id: string) =>
  t.as(who, async (db) => ({
    workouts: (await db.query('select 1 from workouts where id = $1', [id])).rows.length,
    items: (await db.query('select 1 from workout_items where workout_id = $1', [id])).rows.length,
    texts: (await db.query('select 1 from workout_translations where workout_id = $1', [id])).rows.length,
    catalog: (await db.query('select 1 from workout_catalog where id = $1', [id])).rows.length,
  }))

test('visitors see published workouts, their items and reviewed text, and nothing else', async () => {
  const exercise = await publishedExercise(t, editor)
  const live = await draftWorkout(t, editor, [{ exercise, seconds: 30 }])
  const draft = await draftWorkout(t, editor, [{ exercise, seconds: 30 }])
  await publish(live)
  for (const who of [null, user]) {
    expect(await seen(who, live)).toEqual({ workouts: 1, items: 1, texts: 3, catalog: 1 })
    expect(await seen(who, draft)).toEqual({ workouts: 0, items: 0, texts: 0, catalog: 0 })
  }
  expect(await seen(editor, draft)).toEqual({ workouts: 1, items: 1, texts: 3, catalog: 0 })
})

test('publishing needs items, published exercises and three reviewed texts', async () => {
  const exercise = await publishedExercise(t, editor)
  const draftExercise = await t.as(editor, async (db) =>
    (await one<{ id: string }>(db, "insert into exercises (slug, source) values ('draft-one', 'treyner') returning id")).id,
  )
  const cases = [
    await draftWorkout(t, editor, []),
    await draftWorkout(t, editor, [{ exercise: draftExercise, reps: 10 }]),
    await draftWorkout(t, editor, [{ exercise, reps: 10 }], ['uz', 'en']),
  ]
  for (const id of cases) {
    await expect(publish(id)).rejects.toThrow('workout_incomplete')
    expect(await statusOf(id)).toBe('draft')
  }
})

test('setting an exercise back to draft takes its published workouts offline', async () => {
  const exercise = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise, seconds: 20 }])
  await publish(workout)
  await t.as(editor, (db) => db.query("update exercises set status = 'draft' where id = $1", [exercise]))
  expect(await statusOf(workout)).toBe('draft')
})

test('a draft text takes a published workout offline', async () => {
  const exercise = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise, seconds: 20 }])
  await publish(workout)
  await t.as(editor, (db) =>
    db.query("update workout_translations set title = 'Changed' where workout_id = $1 and language = 'ru'", [workout]),
  )
  expect(await statusOf(workout)).toBe('draft')
})

test('adding a draft exercise to a published workout takes it offline', async () => {
  const exercise = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise, seconds: 20 }])
  await publish(workout)
  const other = await t.as(editor, async (db) =>
    (await one<{ id: string }>(db, "insert into exercises (slug, source) values ('draft-two', 'treyner') returning id")).id,
  )
  await t.as(editor, (db) =>
    db.query('insert into workout_items (workout_id, position, exercise_id, reps) values ($1, 1, $2, 5)', [workout, other]),
  )
  expect(await statusOf(workout)).toBe('draft')
})

test('users cannot write workouts; editors can', async () => {
  await expect(
    t.as(user, (db) =>
      db.query("insert into workouts (slug, level, goal, body_area) values ('mine', 'beginner', 'stay-fit', 'core')"),
    ),
  ).rejects.toThrow(/row-level security|permission denied/)
  const exercise = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise, seconds: 20 }])
  await t.as(user, (db) => db.query("update workouts set slug = 'taken' where id = $1", [workout]))
  await t.as(user, (db) => db.query('delete from workout_items where workout_id = $1', [workout]))
  expect(await seen(editor, workout)).toMatchObject({ items: 1 })
  expect((await one<{ slug: string }>(t.admin, 'select slug from workouts where id = $1', [workout])).slug).not.toBe('taken')
})

test('an item has exactly one of reps or seconds, within limits', async () => {
  const exercise = await publishedExercise(t, editor)
  for (const bad of [{ reps: 10, seconds: 30 }, {}, { seconds: 4 }, { seconds: 601 }, { reps: 0 }, { reps: 10, rest: 301 }]) {
    await expect(draftWorkout(t, editor, [{ exercise, ...bad }])).rejects.toThrow(/check constraint/)
  }
})

test('the catalog adds up duration from seconds, reps x tempo and rest', async () => {
  const timed = await publishedExercise(t, editor)
  const counted = await publishedExercise(t, editor, { down: 2, hold: 0.5, up: 1.5 })
  const workout = await draftWorkout(t, editor, [
    { exercise: timed, seconds: 30, rest: 15 },
    { exercise: timed, seconds: 30, rest: 15 },
    { exercise: counted, reps: 10, rest: 15 },
  ])
  await publish(workout)
  const row = await t.as(user, (db) =>
    one<{ duration_seconds: number; equipment: string[]; primary_muscles: string[] }>(
      db,
      'select duration_seconds, equipment, primary_muscles from workout_catalog where id = $1',
      [workout],
    ),
  )
  expect(row).toEqual({ duration_seconds: 130, equipment: ['dumbbell'], primary_muscles: ['chest'] })
})

test('editing a workout lands in the audit log', async () => {
  const exercise = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise, seconds: 20 }])
  await t.as(editor, (db) => db.query("update workouts set level = 'advanced' where id = $1", [workout]))
  await t.as(editor, (db) =>
    db.query("update workout_translations set title = 'New' where workout_id = $1 and language = 'uz'", [workout]),
  )
  const rows = await t.as(admin, async (db) =>
    (await db.query<{ table_name: string; row_id: string }>(
      "select table_name, row_id from audit_log where action = 'update' and (row_id = $1 or row_id = $1 || ':uz')",
      [workout],
    )).rows,
  )
  expect(rows.map((row) => row.table_name).sort()).toEqual(['workout_translations', 'workouts'])
})

test('visitors can run no internal function except the ones their pages need', async () => {
  const { rows } = await t.admin.query<{ name: string }>(
    `select p.proname as name from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'private' and p.prorettype <> 'trigger'::regtype
       and has_function_privilege('anon', p.oid, 'execute')`,
  )
  // Search in the library, and whether an announcement is meant for them now.
  expect(rows.map((row) => row.name).sort()).toEqual(['is_current', 'search_key'])
})

test('items are replaced in one save, and a save from an old version changes nothing', async () => {
  const one_ = await publishedExercise(t, editor)
  const two = await publishedExercise(t, editor)
  const workout = await draftWorkout(t, editor, [{ exercise: one_, seconds: 20 }])
  await publish(workout)
  const version = async () => (await one<{ v: string }>(t.admin, 'select updated_at::text as v from workouts where id = $1', [workout])).v
  const replace = (expected: string, items: unknown[]) =>
    t.as(editor, async (db) =>
      (await one<{ v: string | null }>(db, 'select public.replace_workout_items($1, $2::timestamptz, $3::jsonb)::text as v', [workout, expected, JSON.stringify(items)])).v,
    )
  const opened = await version()
  const saved = await replace(opened, [
    { exerciseId: two, reps: 12, restSeconds: 20 },
    { exerciseId: one_, seconds: 40, restSeconds: 0 },
  ])
  expect(saved).not.toBeNull()
  expect(await replace(opened, [])).toBeNull()
  const { rows } = await t.admin.query('select position, exercise_id, reps, seconds, rest_seconds from workout_items where workout_id = $1 order by position', [workout])
  expect(rows).toEqual([
    { position: 0, exercise_id: two, reps: 12, seconds: null, rest_seconds: 20 },
    { position: 1, exercise_id: one_, reps: null, seconds: 40, rest_seconds: 0 },
  ])
  expect(await statusOf(workout)).toBe('published')
  await expect(t.as(user, (db) => db.query('select public.replace_workout_items($1, now(), $2::jsonb)', [workout, '[]']))).resolves.toBeDefined()
  expect(await statusOf(workout)).toBe('published')
})
