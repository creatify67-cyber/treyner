import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let editor: string
let today: string
const people: Record<string, string> = {}

type Dashboard = {
  today: string
  people: number
  newUsers: number[]
  active: number[]
  workouts: number[]
  top: { workoutId: string | null; title: string; titles: Record<string, string> | null; count: number; people: number }[]
  retention: { days: number; joined: number; kept: number }[]
}
const ask = (days: number) => (db: Db) =>
  one<{ data: Dashboard }>(db, 'select admin_dashboard($1) as data', [days]).then((row) => row.data)

const daysAgo = async (count: number) =>
  (await one<{ day: string }>(t.admin, "select ((now() at time zone 'Asia/Tashkent')::date - $1::int)::text as day", [count])).day

/** Somebody who joined at noon in Tashkent, that many days ago. */
async function join(name: string, ago: number) {
  const id = await t.makeUser('user')
  await t.admin.query("update auth.users set created_at = ($2::date + time '12:00') at time zone 'Asia/Tashkent' where id = $1", [id, await daysAgo(ago)])
  people[name] = id
}
const opened = async (name: string, ago: number) =>
  t.admin.query('insert into active_days (user_id, day) values ($1, $2)', [people[name], await daysAgo(ago)])
const trained = async (name: string, ago: number, title: string, workoutId: string | null = null) => {
  const day = await daysAgo(ago)
  await t.admin.query(
    `insert into workout_logs (id, user_id, workout_id, title, started_at, local_date, duration_seconds, kcal)
     values (gen_random_uuid(), $1, $2, $3, $4::date + time '06:00', $4, 600, 50)`,
    [people[name], workoutId, title, day],
  )
}

beforeAll(async () => {
  t = await createTestDb()
  editor = await t.makeUser('editor')
  // The editor is here since long ago and never opened the app.
  await t.admin.query("update auth.users set created_at = now() - interval '400 days' where id = $1", [editor])
  today = await daysAgo(0)

  for (const [name, ago] of [['six', 6], ['seven', 7], ['twentynine', 29], ['thirty', 30], ['forty', 40]] as const) await join(name, ago)
  await opened('six', 0)
  await opened('seven', 0) // exactly 7 days after joining
  await opened('twentynine', 23) // 6 days after joining: not kept
  await trained('thirty', 0, 'Core', null) // exactly 30 days after
  await opened('forty', 33) // 7 days after, but never 30

  const { id: workout } = await one<{ id: string }>(
    t.admin,
    "insert into workouts (slug, level, goal, body_area) values ('core', 'beginner', 'stay-fit', 'core') returning id",
  )
  await t.admin.query("insert into workout_translations (workout_id, language, title) values ($1, 'uz', 'Qorin'), ($1, 'en', 'Core new')", [workout])
  await opened('six', 1)
  await trained('six', 1, 'Core old', workout) // opened and trained on one day: one active person
  await trained('seven', 1, 'Core old', workout)
  await trained('seven', 1, 'Core old', workout)
})
afterAll(() => t?.close())

test('counts by day run from the oldest day to today', async () => {
  const data = await t.as(editor, ask(7))
  expect(data.today).toBe(today)
  expect(data.people).toBe(6)
  expect(data.newUsers).toEqual([1, 0, 0, 0, 0, 0, 0])
  expect(data.active).toEqual([0, 0, 0, 0, 0, 2, 3])
  expect(data.workouts).toEqual([0, 0, 0, 0, 0, 3, 1])
  const month = await t.as(editor, ask(30))
  expect([month.newUsers.length, month.active.length, month.workouts.length]).toEqual([30, 30, 30])
  expect(month.newUsers.reduce((sum, count) => sum + count)).toBe(3)
})

test('top workouts carry their names now, or the name they were done under', async () => {
  const { top } = await t.as(editor, ask(7))
  expect(top).toEqual([
    { workoutId: expect.any(String), title: 'Core old', titles: { uz: 'Qorin', en: 'Core new' }, count: 3, people: 2 },
    { workoutId: null, title: 'Core', titles: null, count: 1, people: 1 },
  ])
})

test('retention counts people who were active that many days after joining, or later', async () => {
  const { retention } = await t.as(editor, ask(7))
  // The editor also joined long ago, and never came back.
  expect(retention).toEqual([
    { days: 7, joined: 5, kept: 3 },
    { days: 30, joined: 3, kept: 1 },
  ])
})

test('a sign-up late in the UTC evening belongs to the next day in Tashkent', async () => {
  const fresh = await createTestDb()
  try {
    const boss = await fresh.makeUser('admin')
    await fresh.admin.query("update auth.users set created_at = now() - interval '400 days' where id = $1", [boss])
    await fresh.admin.query(
      "insert into auth.users (email, created_at) values ('late@example.test', (((now() at time zone 'Asia/Tashkent')::date - 3) + time '20:30') at time zone 'UTC')",
    )
    const { newUsers } = await fresh.as(boss, ask(7))
    expect(newUsers).toEqual([0, 0, 0, 0, 1, 0, 0])
  } finally {
    await fresh.close()
  }
})

test('staff may ask, others may not', async () => {
  const user = people.six
  await expect(t.as(user, ask(7))).rejects.toMatchObject({ code: '42501' })
  await expect(t.as(null, ask(7))).rejects.toThrow(/permission denied/)
  await expect(t.as(editor, ask(8))).rejects.toMatchObject({ code: '23514' })
})

test('a visit counts once a day, for the person who made it', async () => {
  const visitor = await t.makeUser('user')
  const visit = (day: string) => (db: Db) => db.query('select note_visit($1)', [day])
  const { utc } = await one<{ utc: string }>(t.admin, "select (now() at time zone 'utc')::date::text as utc")
  await t.as(visitor, visit(utc))
  await t.as(visitor, visit(utc))
  const { rows } = await t.admin.query('select day::text from active_days where user_id = $1', [visitor])
  expect(rows).toEqual([{ day: utc }])
  for (const day of ['2020-01-01', '2100-01-01', 'today', '']) await expect(t.as(visitor, visit(day))).rejects.toMatchObject({ code: '23514' })
  await expect(t.as(null, visit(utc))).rejects.toThrow(/permission denied/)

  const read = async (who: string) => (await t.as(who, (db) => db.query('select * from active_days where user_id = $1', [visitor]))).rows.length
  expect([await read(visitor), await read(editor)]).toEqual([1, 0])
  await expect(
    t.as(visitor, (db) => db.query('insert into active_days (user_id, day) values ($1, $2)', [editor, utc])),
  ).rejects.toThrow(/row-level security/)
})
