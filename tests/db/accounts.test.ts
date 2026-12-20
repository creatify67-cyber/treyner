import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, other: string, editor: string, admin: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  other = await t.makeUser('user')
  editor = await t.makeUser('editor')
  admin = await t.makeUser('admin')
})
afterAll(() => t?.close())

const roleOf = async (id: string) =>
  (await one<{ role: string }>(t.admin, 'select role from user_roles where user_id = $1', [id])).role

const flagsOf = (id: string) =>
  one<{ is_premium: boolean; disabled: boolean }>(
    t.admin,
    'select is_premium, disabled from account_flags where user_id = $1',
    [id],
  )

test('signing up creates a profile, the user role and default flags', async () => {
  expect(await roleOf(user)).toBe('user')
  expect(await flagsOf(user)).toEqual({ is_premium: false, disabled: false })
  const profile = await one(t.admin, 'select language from profiles where id = $1', [user])
  expect(profile).toEqual({ language: 'uz' })
})

test('user can read and edit own profile', async () => {
  await t.as(user, (db) =>
    db.query("update profiles set display_name = 'Ali', language = 'ru' where id = $1", [user]),
  )
  const mine = await t.as(user, (db) => one(db, 'select display_name, language from profiles'))
  expect(mine).toEqual({ display_name: 'Ali', language: 'ru' })
})

test('user cannot read or edit another profile', async () => {
  const seen = await t.as(user, (db) => db.query('select * from profiles where id = $1', [other]))
  expect(seen.rows).toEqual([])
  await t.as(user, (db) => db.query("update profiles set display_name = 'x' where id = $1", [other]))
  const row = await one(t.admin, 'select display_name from profiles where id = $1', [other])
  expect(row).toEqual({ display_name: null })
})

test('user cannot change own role', async () => {
  await t.as(user, (db) => db.query("update user_roles set role = 'admin' where user_id = $1", [user]))
  expect(await roleOf(user)).toBe('user')
})

test('user cannot add or remove role rows', async () => {
  await expect(
    t.as(user, (db) => db.query("insert into user_roles values (gen_random_uuid(), 'admin')")),
  ).rejects.toThrow(/permission denied/)
  await expect(
    t.as(user, (db) => db.query('delete from user_roles where user_id = $1', [user])),
  ).rejects.toThrow(/permission denied/)
})

test('user cannot set own is_premium', async () => {
  await t.as(user, (db) =>
    db.query('update account_flags set is_premium = true where user_id = $1', [user]),
  )
  expect((await flagsOf(user)).is_premium).toBe(false)
})

test('editor cannot change any role or flag', async () => {
  await t.as(editor, (db) => db.query("update user_roles set role = 'admin'"))
  await t.as(editor, (db) => db.query('update account_flags set is_premium = true'))
  expect(await roleOf(editor)).toBe('editor')
  expect(await roleOf(user)).toBe('user')
  expect((await flagsOf(user)).is_premium).toBe(false)
})

test('admin can make an editor', async () => {
  await t.as(admin, (db) => db.query("update user_roles set role = 'editor' where user_id = $1", [other]))
  expect(await roleOf(other)).toBe('editor')
})

test('signed-out visitor cannot read accounts', async () => {
  for (const table of ['profiles', 'user_roles', 'account_flags']) {
    await expect(t.as(null, (db) => db.query(`select * from ${table}`))).rejects.toThrow(
      /permission denied/,
    )
  }
})

test('disabled user cannot edit own profile', async () => {
  const id = await t.makeUser('user')
  await t.as(admin, (db) => db.query('update account_flags set disabled = true where user_id = $1', [id]))
  await t.as(id, (db) => db.query("update profiles set display_name = 'x' where id = $1", [id]))
  expect(await one(t.admin, 'select display_name from profiles where id = $1', [id])).toEqual({
    display_name: null,
  })
})

test('disabled admin loses admin rights', async () => {
  const id = await t.makeUser('admin')
  await t.admin.query('update account_flags set disabled = true where user_id = $1', [id])
  await t.as(id, (db) => db.query('update account_flags set disabled = false where user_id = $1', [id]))
  expect((await flagsOf(id)).disabled).toBe(true)
})

test('every public table has row security on', async () => {
  const { rows } = await t.admin.query<{ relname: string; relrowsecurity: boolean }>(
    "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'",
  )
  expect(rows.length).toBeGreaterThanOrEqual(6)
  expect(rows.filter((row) => !row.relrowsecurity)).toEqual([])
})
