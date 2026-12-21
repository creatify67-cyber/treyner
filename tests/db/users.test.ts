import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, admin: string
const email = 'Madina.K@example.test'
// Numbers that appear nowhere else, so finding one means a leak.
const weight = 83.25
const kcal = 417.3

beforeAll(async () => {
  t = await createTestDb()
  ;[user, editor, admin] = [await t.makeUser('user'), await t.makeUser('editor'), await t.makeUser('admin')]
  await t.admin.query('update auth.users set email = $2, last_sign_in_at = $3 where id = $1', [user, email, '2026-12-19T08:00:00Z'])
  await t.as(user, async (db) => {
    await db.query('select save_answers($1)', [
      JSON.stringify({ goal: 'stay-fit', level: 'beginner', daysPerWeek: 3, focusAreas: ['core'], equipment: ['dumbbell'], language: 'ru', editedAt: '2026-12-01T08:00:00Z' }),
    ])
    await db.query('select save_body_metric($1)', [JSON.stringify({ date: '2026-12-01', weightKg: weight, editedAt: '2026-12-01T08:00:00Z' })])
    for (const [day, title] of [['2026-12-02', 'First'], ['2026-12-05', 'Second']]) {
      await db.query('select save_workout_log($1)', [
        JSON.stringify({ id: crypto.randomUUID(), workoutId: null, title, startedAt: `${day}T07:00:00Z`, localDate: day, durationSeconds: 600, kcal }),
      ])
    }
  })
})
afterAll(() => t?.close())

type Row = { id: string; email: string; role: string; disabled: boolean; workouts: number; last_workout: string; total: number }
const list = async (db: Db, search: string | null = null, role: string | null = null, disabled: boolean | null = null, page = 1) =>
  (await db.query<Row>('select * from admin_users($1, $2, $3, $4)', [search, role, disabled, page])).rows

const calls: [string, (db: Db) => Promise<unknown>][] = [
  ['admin_users', (db) => list(db)],
  ['admin_user', (db) => db.query('select admin_user($1)', [user])],
  ['export_users', (db) => db.query('select export_users()')],
  ['admin_audit', (db) => db.query('select * from admin_audit(null, null, null, 1)')],
]

test.each(calls)('%s answers admins only', async (_, call) => {
  await expect(t.as(editor, call)).rejects.toMatchObject({ code: '42501' })
  await expect(t.as(user, call)).rejects.toMatchObject({ code: '42501' })
  await expect(t.as(null, call)).rejects.toThrow(/permission denied/)
  await t.as(admin, call)
})

test('people are found by part of their email, in any case', async () => {
  const rows = await t.as(admin, (db) => list(db, 'madina.k'))
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ id: user, email, role: 'user', disabled: false, workouts: 2, total: 1 })
  expect(await t.as(admin, (db) => list(db, '%'))).toEqual([])
  expect(await t.as(admin, (db) => list(db, '  '))).toHaveLength(3)
})

test('people are filtered by role and by disabled', async () => {
  expect((await t.as(admin, (db) => list(db, null, 'editor'))).map((row) => row.id)).toEqual([editor])
  expect(await t.as(admin, (db) => list(db, null, null, true))).toEqual([])
})

test('the list comes fifty at a time, newest first', async () => {
  const fresh = await createTestDb()
  try {
    const boss = await fresh.makeUser('admin')
    await fresh.admin.query(
      "insert into auth.users (email, created_at) select 'p' || n || '@example.test', now() - n * interval '1 hour' from generate_series(1, 60) as n",
    )
    const first = await fresh.as(boss, (db) => list(db))
    const second = await fresh.as(boss, (db) => list(db, null, null, null, 2))
    expect([first.length, second.length, first[0].total]).toEqual([50, 11, 61])
    expect(first[1].email).toBe('p1@example.test')
    expect(second.at(-1)?.email).toBe('p60@example.test')
  } finally {
    await fresh.close()
  }
})

type Person = { history: { title: string }[] } & Record<string, unknown>
const person = async (id: string) =>
  (await t.as(admin, (db) => one<{ person: Person | null }>(db, 'select admin_user($1) as person', [id]))).person

test('one person: profile and finished workouts, newest first', async () => {
  expect(await person(user)).toMatchObject({
    id: user,
    email,
    role: 'user',
    disabled: false,
    language: 'ru',
    goal: 'stay-fit',
    level: 'beginner',
    daysPerWeek: 3,
    focusAreas: ['core'],
    equipment: ['dumbbell'],
    workouts: 2,
    history: [
      { title: 'Second', localDate: '2026-12-05', durationSeconds: 600 },
      { title: 'First', localDate: '2026-12-02', durationSeconds: 600 },
    ],
  })
  expect(await person(crypto.randomUUID())).toBeNull()
})

test('weight, and calories worked out from it, never reach staff', async () => {
  const answers = await t.as(admin, async (db) => [
    await list(db),
    (await db.query('select admin_user($1)', [user])).rows,
    (await db.query('select export_users()')).rows,
  ])
  const text = JSON.stringify(answers)
  expect(text).toContain(email)
  expect(text).not.toMatch(/kcal|calor|weight/i)
  expect(text).not.toContain(String(weight))
  expect(text).not.toContain(String(kcal))
  for (const table of ['workout_logs', 'exercise_logs', 'body_metrics']) {
    expect((await t.as(admin, (db) => db.query(`select * from ${table}`))).rows).toEqual([])
  }
})

test('an export holds everybody and leaves a trace', async () => {
  const { people } = await t.as(admin, (db) => one<{ people: { email: string }[] }>(db, 'select export_users() as people'))
  expect(people).toHaveLength(3)
  const entry = await one(t.admin, "select actor, table_name, before, after from audit_log where action = 'export' order by id desc limit 1")
  expect(entry).toEqual({ actor: admin, table_name: 'users', before: null, after: { count: 3 } })
})

type Entry = { action: string; actor: string; actor_email: string; table_name: string; total: number; before: object; after: object }
const audit = async (only: { table?: string; action?: string; who?: string } = {}) =>
  t.as(admin, async (db) =>
    (await db.query<Entry>('select * from admin_audit($1, $2, $3, 1)', [only.table ?? null, only.action ?? null, only.who ?? null])).rows,
  )

test('the audit log says who, and is filtered by table, action and person', async () => {
  await t.as(editor, (db) => db.query("insert into exercises (slug, source) values ('plank', 'repdb')"))
  await t.as(editor, (db) => db.query("update exercises set category = 'core' where slug = 'plank'"))
  const all = await audit()
  expect(all[0]).toMatchObject({ actor: editor, table_name: 'exercises', action: 'update', before: { category: null }, after: { category: 'core' } })
  expect(all[0].actor_email).toMatch(/^editor-/)
  expect((await audit({ table: 'exercises' })).map((entry) => entry.action)).toEqual(['update', 'insert'])
  const inserts = await audit({ table: 'exercises', action: 'insert' })
  expect(inserts.map((entry) => entry.total)).toEqual([1])
  expect((await audit({ who: 'EDITOR-' })).every((entry) => entry.actor === editor)).toBe(true)
  expect(await audit({ who: 'nobody@' })).toEqual([])
})
