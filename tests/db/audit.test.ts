import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, admin: string, exercise: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  editor = await t.makeUser('editor')
  admin = await t.makeUser('admin')
  exercise = await t.as(editor, async (db) =>
    (
      await one<{ id: string }>(
        db,
        "insert into exercises (slug, source, category) values ('plank', 'repdb', 'core') returning id",
      )
    ).id,
  )
})
afterAll(() => t?.close())

type Entry = {
  actor: string | null
  action: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}

const entries = async (table: string, row: string) =>
  (
    await t.admin.query<Entry>(
      'select actor, action, before, after from audit_log where table_name = $1 and row_id = $2 order by id',
      [table, row],
    )
  ).rows

test('editor changes are logged with actor, before and after', async () => {
  await t.as(editor, (db) => db.query("update exercises set category = 'abs' where id = $1", [exercise]))
  const [added, changed] = await entries('exercises', exercise)
  expect(added).toMatchObject({ actor: editor, action: 'insert', before: null })
  expect(changed).toMatchObject({
    actor: editor,
    action: 'update',
    before: { category: 'core' },
    after: { category: 'abs' },
  })
})

test('translation changes are logged per language', async () => {
  await t.as(editor, (db) =>
    db.query("insert into exercise_translations (exercise_id, language, name) values ($1, 'uz', 'Planka')", [
      exercise,
    ]),
  )
  expect(await entries('exercise_translations', `${exercise}:uz`)).toHaveLength(1)
})

test('role changes are logged', async () => {
  const someone = await t.makeUser('user')
  await t.as(admin, (db) => db.query("update user_roles set role = 'editor' where user_id = $1", [someone]))
  expect((await entries('user_roles', someone)).at(-1)).toMatchObject({
    actor: admin,
    before: { role: 'user' },
    after: { role: 'editor' },
  })
})

test('bulk imports by our scripts are not logged row by row', async () => {
  const { id } = await t.asService((db) =>
    one<{ id: string }>(db, "insert into exercises (slug, source) values ('imported', 'repdb') returning id"),
  )
  expect(await entries('exercises', id)).toEqual([])
})

test('only admins read the audit log', async () => {
  const visible = (who: string) =>
    t.as(who, async (db) => (await db.query('select 1 from audit_log')).rows.length)
  expect(await visible(user)).toBe(0)
  expect(await visible(editor)).toBe(0)
  expect(await visible(admin)).toBeGreaterThan(0)
  await expect(t.as(null, (db) => db.query('select 1 from audit_log'))).rejects.toThrow(/permission denied/)
})

test.each(["delete from audit_log", "update audit_log set action = 'x'", 'truncate audit_log'])(
  'nobody can tamper with the audit log: %s',
  async (sql) => {
    await expect(t.as(admin, (db) => db.query(sql))).rejects.toThrow(/permission denied/)
    await expect(t.asService((db) => db.query(sql))).rejects.toThrow(/permission denied/)
  },
)
