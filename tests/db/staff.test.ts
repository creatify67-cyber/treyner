import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, admin: string

beforeAll(async () => {
  t = await createTestDb()
})
beforeEach(async () => {
  ;[user, editor, admin] = [await t.makeUser('user'), await t.makeUser('editor'), await t.makeUser('admin')]
})
afterAll(() => t?.close())

const addAuthenticator = (id: string, status = 'verified') =>
  t.admin.query('insert into auth.mfa_factors (user_id, status) values ($1, $2)', [id, status])
const access = (db: Db) => one<{ role: string; disabled: boolean; code: string }>(db, 'select * from my_access()')
const seesDrafts = async (db: Db) => (await db.query('select 1 from exercises')).rows.length > 0
const roleOf = async (id: string) =>
  (await one<{ role: string }>(t.admin, 'select role from user_roles where user_id = $1', [id])).role

beforeAll(async () => {
  await t.admin.query("insert into exercises (slug, source) values ('a-draft', 'repdb')")
})

test('staff without an authenticator work as before', async () => {
  expect(await t.as(editor, access)).toEqual({ role: 'editor', disabled: false, code: 'ok', agreed: true })
  expect(await t.as(editor, seesDrafts)).toBe(true)
})

test('staff with an authenticator are ordinary users until they give a code', async () => {
  await addAuthenticator(editor)
  expect(await t.as(editor, access)).toEqual({ role: 'editor', disabled: false, code: 'needed', agreed: true })
  expect(await t.as(editor, seesDrafts)).toBe(false)
  // The app itself goes on working.
  await t.as(editor, (db) => db.query("update profiles set language = 'ru' where id = $1", [editor]))
  expect(await one(t.admin, 'select language from profiles where id = $1', [editor])).toEqual({ language: 'ru' })

  expect(await t.asWithCode(editor, access)).toMatchObject({ code: 'ok' })
  expect(await t.asWithCode(editor, seesDrafts)).toBe(true)
})

test('an authenticator that was never confirmed changes nothing', async () => {
  await addAuthenticator(editor, 'unverified')
  expect(await t.as(editor, access)).toMatchObject({ code: 'ok' })
  expect(await t.as(editor, seesDrafts)).toBe(true)
})

test('a code never makes somebody more than they are', async () => {
  await addAuthenticator(user)
  expect(await t.asWithCode(user, access)).toEqual({ role: 'user', disabled: false, code: 'ok', agreed: true })
  expect(await t.as(user, access)).toMatchObject({ code: 'ok' })
  expect(await t.asWithCode(user, seesDrafts)).toBe(false)
})

const turn = (on: boolean) => (db: Db) => db.query('select set_staff_code_required($1)', [on])

test('only an admin who gave a code can ask it of all staff', async () => {
  await expect(t.as(admin, turn(true))).rejects.toThrow(/code_first/)
  await expect(t.asWithCode(editor, turn(true))).rejects.toMatchObject({ code: '42501' })
  await expect(t.asWithCode(user, turn(true))).rejects.toMatchObject({ code: '42501' })
  await expect(t.as(null, turn(true))).rejects.toThrow(/permission denied/)
  await expect(
    t.asWithCode(admin, (db) => db.query('update app_settings set staff_code_required = true')),
  ).rejects.toThrow(/permission denied/)
})

test('once it is asked of all staff, those without an authenticator have to add one', async () => {
  await t.asWithCode(admin, turn(true))
  try {
    expect(await t.as(editor, access)).toEqual({ role: 'editor', disabled: false, code: 'setup', agreed: true })
    expect(await t.as(editor, seesDrafts)).toBe(false)
    expect(await t.as(user, access)).toMatchObject({ code: 'ok' })
    // The admin is not locked out: a code still works, and turns it off again.
    expect(await t.asWithCode(admin, access)).toMatchObject({ role: 'admin', code: 'ok' })
    const entry = await one(
      t.admin,
      "select actor, before -> 'staff_code_required' as was, after -> 'staff_code_required' as now_is from audit_log where table_name = 'app_settings' order by id desc limit 1",
    )
    expect(entry).toEqual({ actor: admin, was: false, now_is: true })
  } finally {
    await t.asWithCode(admin, turn(false))
  }
  expect(await t.as(editor, access)).toMatchObject({ code: 'ok' })
})

const setRole = (id: string, role: string) => (db: Db) =>
  db.query('update user_roles set role = $2 where user_id = $1', [id, role])
const setDisabled = (id: string, disabled: boolean) => (db: Db) =>
  db.query('update account_flags set disabled = $2 where user_id = $1', [id, disabled])

test('admins cannot change their own role or disable themselves', async () => {
  await expect(t.as(admin, setRole(admin, 'user'))).rejects.toThrow(/own_account/)
  await expect(t.as(admin, setDisabled(admin, true))).rejects.toThrow(/own_account/)
  expect(await roleOf(admin)).toBe('admin')
})

test('a demoted or disabled admin can change nobody', async () => {
  const other = await t.makeUser('admin')
  await t.as(admin, setRole(other, 'editor'))
  await t.as(other, setRole(user, 'admin'))
  expect(await roleOf(user)).toBe('user')

  const third = await t.makeUser('admin')
  await t.as(admin, setDisabled(third, true))
  await t.as(third, setRole(user, 'admin'))
  expect(await roleOf(user)).toBe('user')
})

test('our own scripts can still change any role', async () => {
  await t.asService(setRole(user, 'admin'))
  expect(await roleOf(user)).toBe('admin')
})

test('a disabled account can neither save nor read its own data', async () => {
  const log = { id: crypto.randomUUID(), workoutId: null, title: 'W', startedAt: '2026-12-20T07:00:00Z', localDate: '2026-12-20', durationSeconds: 60, kcal: 5 }
  const save = (db: Db) => db.query('select save_workout_log($1)', [JSON.stringify(log)])
  const body = (db: Db) => db.query('select save_body_metric($1)', [JSON.stringify({ date: '2026-12-20', weightKg: 70, editedAt: '2026-12-20T07:00:00Z' })])
  const plan = (db: Db) =>
    db.query('select save_user_plan($1)', [
      JSON.stringify({ id: crypto.randomUUID(), kind: 'plan', planId: null, titles: {}, startDate: '2026-12-20', days: [null], endedOn: null, editedAt: '2026-12-20T07:00:00Z' }),
    ])
  for (const job of [save, body, plan]) await t.as(user, job)
  const counts = (db: Db) =>
    one(db, 'select (select count(*)::int from workout_logs) as logs, (select count(*)::int from body_metrics) as body, (select count(*)::int from user_plans) as plans')
  expect(await t.as(user, counts)).toEqual({ logs: 1, body: 1, plans: 1 })

  await t.as(admin, setDisabled(user, true))
  expect(await t.as(user, access)).toMatchObject({ disabled: true })
  expect(await t.as(user, counts)).toEqual({ logs: 0, body: 0, plans: 0 })
  log.id = crypto.randomUUID()
  for (const job of [save, body, plan]) await expect(t.as(user, job)).rejects.toThrow(/row-level security/)

  // Nothing was lost.
  await t.as(admin, setDisabled(user, false))
  expect(await t.as(user, counts)).toEqual({ logs: 1, body: 1, plans: 1 })
})
