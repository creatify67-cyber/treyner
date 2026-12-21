import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, admin: string

beforeAll(async () => {
  t = await createTestDb()
  ;[user, editor, admin] = [await t.makeUser('user'), await t.makeUser('editor'), await t.makeUser('admin')]
})
afterAll(() => t?.close())

const read = (db: Db) => one<Record<string, unknown>>(db, 'select id, default_rest_seconds, flags, texts, updated_at from app_settings')

test('everyone reads the settings, visitors too', async () => {
  for (const who of [null, user, editor, admin]) {
    expect(await t.as(who, read)).toMatchObject({ id: 'app', default_rest_seconds: 30, flags: {}, texts: {} })
  }
})

test('visitors are not told whether staff need a code', async () => {
  const ask = (db: Db) => one(db, 'select staff_code_required from app_settings')
  await expect(t.as(null, ask)).rejects.toThrow(/permission denied/)
  expect(await t.as(admin, ask)).toEqual({ staff_code_required: false })
})

test('only admins change them, and each change is in the audit log', async () => {
  const change = (db: Db) => db.query('update app_settings set default_rest_seconds = 45 returning updated_at')
  await expect(t.as(null, change)).rejects.toThrow(/permission denied/)
  for (const who of [user, editor]) expect((await t.as(who, change)).rows).toEqual([])
  const before = await read(t.admin)
  expect((await t.as(admin, change)).rows).toHaveLength(1)
  const after = await read(t.admin)
  expect(after.default_rest_seconds).toBe(45)
  expect(after.updated_at).not.toEqual(before.updated_at)
  const entry = await one(t.admin, "select actor, row_id, action from audit_log where table_name = 'app_settings' order by id desc limit 1")
  expect(entry).toEqual({ actor: admin, row_id: 'app', action: 'update' })
})

test.each([
  'default_rest_seconds = -1',
  'default_rest_seconds = 301',
  `flags = '[]'`,
  `texts = '"x"'`,
  `texts = jsonb_build_object('uz', repeat('x', 60000))`,
])('refuses %s', async (change) => {
  await expect(t.as(admin, (db) => db.query(`update app_settings set ${change}`))).rejects.toMatchObject({ code: '23514' })
})

test('there is always exactly one row', async () => {
  await expect(t.as(admin, (db) => db.query('delete from app_settings'))).rejects.toThrow(/permission denied/)
  await expect(t.as(admin, (db) => db.query("insert into app_settings (id) values ('app')"))).rejects.toThrow(/permission denied/)
  await expect(t.admin.query("insert into app_settings (id) values ('other')")).rejects.toMatchObject({ code: '23514' })
})

test('no function changes or removes rows without saying which', async () => {
  // Supabase refuses that through its API (pg-safeupdate), which this test database does not have.
  const { rows } = await t.admin.query<{ name: string; source: string }>(
    "select proname as name, prosrc as source from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)",
  )
  const careless = rows.filter(({ source }) =>
    source
      .replace(/--.*$/gm, '')
      .split(';')
      .some((statement) => /^\s*(begin\s+)?(update|delete\s+from)\s+public\./i.test(statement) && !/\bwhere\b/i.test(statement)),
  )
  expect(careless.map((row) => row.name)).toEqual([])
})
