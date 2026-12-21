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

test('every table staff can write is in the audit log', async () => {
  // From the policies themselves, so a table added later cannot be forgotten.
  const { rows } = await t.admin.query<{ tablename: string; audited: boolean }>(`
    select distinct p.tablename, exists (
      select 1 from pg_trigger g
      where g.tgrelid = ('public.' || p.tablename)::regclass and g.tgfoid = 'private.write_audit'::regproc
        and g.tgenabled = 'O' and (g.tgtype & 28) = 28
    ) as audited
    from pg_policies p
    where p.schemaname = 'public' and p.cmd <> 'SELECT'
      and coalesce(p.qual, '') || coalesce(p.with_check, '') ~ 'has_role.*(admin|editor)'
      and p.tablename <> 'profiles'
  `)
  expect(rows.map((row) => row.tablename).sort()).toEqual([
    'account_flags',
    'announcement_translations',
    'announcements',
    'app_settings',
    'exercise_translations',
    'exercises',
    'lesson_translations',
    'lessons',
    'plan_days',
    'plan_translations',
    'plans',
    'user_roles',
    'workout_items',
    'workout_translations',
    'workouts',
  ])
  expect(rows.filter((row) => !row.audited)).toEqual([])
})

test('texts of announcements and lessons have readable row names', async () => {
  const [lesson, announcement] = await t.as(editor, async (db) => {
    const { id: lessonId } = await one<{ id: string }>(db, "insert into lessons (slug) values ('squat') returning id")
    const { id: announcementId } = await one<{ id: string }>(db, 'insert into announcements default values returning id')
    await db.query("insert into lesson_translations (lesson_id, language, title) values ($1, 'ru', 'T')", [lessonId])
    await db.query("insert into announcement_translations (announcement_id, language, title) values ($1, 'uz', 'T')", [announcementId])
    return [lessonId, announcementId]
  })
  expect(await entries('lesson_translations', `${lesson}:ru`)).toHaveLength(1)
  expect(await entries('announcement_translations', `${announcement}:uz`)).toHaveLength(1)
  expect(await entries('lessons', lesson)).toHaveLength(1)
})
