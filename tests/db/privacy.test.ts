import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let anna: string, boris: string, editor: string, admin: string
beforeAll(async () => {
  t = await createTestDb()
})
beforeEach(async () => {
  ;[anna, boris, editor, admin] = [await t.makeUser('user'), await t.makeUser('user'), await t.makeUser('editor'), await t.makeUser('admin')]
})
afterAll(() => t?.close())

const signUp = async (meta: object | null) =>
  (await one<{ id: string }>(t.admin, 'insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id', [`${crypto.randomUUID()}@example.test`, meta])).id
const consentsOf = async (id: string) => (await t.admin.query<{ version: string }>('select version from consents where user_id = $1', [id])).rows.map(({ version }) => version)

test('agreeing at sign-up is written down with the version and the time', async () => {
  const id = await signUp({ privacy_version: '2026-12-27' })
  expect(await one(t.admin, "select version, given_at > now() - interval '1 minute' as now from consents where user_id = $1", [id])).toEqual({ version: '2026-12-27', now: true })
})

test.each([null, {}, { privacy_version: 'yes' }, { privacy_version: null }, { privacy_version: { a: 1 } }])('a sign-up with %j still works and records no consent', async (meta) => {
  const id = await signUp(meta)
  expect(await consentsOf(id)).toEqual([])
  expect(await one(t.admin, 'select count(*)::int as n from profiles where id = $1', [id])).toEqual({ n: 1 })
})

test('people read only their own consent, and nobody writes or removes one by hand', async () => {
  const id = await signUp({ privacy_version: '2026-12-27' })
  const read = (who: string | null) => t.as(who, async (db) => (await db.query<{ user_id: string }>('select user_id from consents')).rows.map((row) => row.user_id))
  expect([await read(id), await read(anna)]).toEqual([[id], [anna]])
  await expect(read(null)).rejects.toThrow(/permission denied/)
  for (const sql of ["insert into consents (version) values ('2026-12-27')", 'delete from consents', "update consents set version = '2020-01-01'"])
    await expect(t.as(id, (db) => db.query(sql))).rejects.toThrow(/permission denied/)
})

test('somebody deletes their account with everything in it, and nobody else changes', async () => {
  for (const id of [anna, boris]) {
    await t.admin.query("insert into body_metrics (user_id, date, weight_kg, edited_at) values ($1, '2026-12-20', 70, now())", [id])
    await t.admin.query("insert into active_days (user_id, day) values ($1, '2026-12-20')", [id])
  }
  await t.as(anna, (db) => db.query('select delete_my_account()'))
  // Every table that names a person, found from the database itself.
  const { rows } = await t.admin.query<{ table: string; column: string }>(
    `select c.conrelid::regclass::text as table, a.attname as column from pg_constraint c
     join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.confrelid = 'auth.users'::regclass`,
  )
  expect(rows.length).toBeGreaterThanOrEqual(8)
  for (const { table, column } of rows) expect(await one(t.admin, `select count(*)::int as n from ${table} where ${column} = $1`, [anna]), table).toEqual({ n: 0 })
  expect(await one(t.admin, 'select count(*)::int as n from auth.users where id = $1', [anna])).toEqual({ n: 0 })
  expect(await one(t.admin, 'select count(*)::int as n from body_metrics where user_id = $1', [boris])).toEqual({ n: 1 })
})

test('visitors have nothing to delete, and staff have to give up their role first', async () => {
  await expect(t.as(null, (db) => db.query('select delete_my_account()'))).rejects.toThrow(/permission denied/)
  for (const id of [editor, admin]) await expect(t.as(id, (db) => db.query('select delete_my_account()'))).rejects.toThrow(/staff_account/)
  expect(await one(t.admin, 'select count(*)::int as n from auth.users where id = any($1)', [[editor, admin]])).toEqual({ n: 2 })
})
