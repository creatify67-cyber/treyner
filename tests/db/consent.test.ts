import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { PRIVACY_VERSION } from '@/lib/privacy/policy'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let newcomer: string, editor: string
beforeAll(async () => {
  t = await createTestDb()
})
beforeEach(async () => {
  ;[newcomer, editor] = [await t.makeUser('user', false), await t.makeUser('editor', false)]
})
afterAll(() => t?.close())

const today = new Date().toISOString().slice(0, 10)
const agree = (who: string | null, version = PRIVACY_VERSION) => t.as(who, (db) => db.query('select agree($1)', [version]))
const access = (who: string) => t.as(who, (db) => one<{ agreed: boolean }>(db, 'select * from my_access()'))

test('the app and the database ask for the same text', async () => {
  expect(await one(t.admin, 'select private.privacy_version() as version')).toEqual({ version: PRIVACY_VERSION })
})

test('nothing is saved before somebody agreed, and everything works after', async () => {
  const saves = {
    visit: (db: Parameters<Parameters<TestDb['as']>[1]>[0]) => db.query('select note_visit($1)', [today]),
    body: (db: Parameters<Parameters<TestDb['as']>[1]>[0]) =>
      db.query('select save_body_metric($1::jsonb)', [JSON.stringify({ date: today, weightKg: 70, editedAt: new Date().toISOString() })]),
    workout: (db: Parameters<Parameters<TestDb['as']>[1]>[0]) =>
      db.query('select save_workout_log($1::jsonb)', [
        JSON.stringify({ id: crypto.randomUUID(), title: 'x', startedAt: `${today}T06:00:00Z`, localDate: today, durationSeconds: 60, kcal: 1 }),
      ]),
  }
  for (const [name, save] of Object.entries(saves)) await expect(t.as(newcomer, save), name).rejects.toThrow(/row-level security/)
  const rename = () => t.as(newcomer, async (db) => (await db.query("update profiles set goal = 'x'")).affectedRows)
  expect(await rename()).toBe(0)
  await expect(t.as(newcomer, (db) => db.query('select create_training_link()'))).rejects.toThrow(/not signed in/)

  expect((await access(newcomer)).agreed).toBe(false)
  await agree(newcomer)
  expect((await access(newcomer)).agreed).toBe(true)
  for (const save of Object.values(saves)) await t.as(newcomer, save)
  expect(await rename()).toBe(1)
})

test('agreeing to an older text does not count, and asks again', async () => {
  await t.admin.query("insert into consents (user_id, version) values ($1, '2026-12-27')", [newcomer])
  expect((await access(newcomer)).agreed).toBe(false)
  await expect(agree(newcomer, '2026-12-27')).rejects.toThrow(/old_version/)
  await agree(newcomer)
  await agree(newcomer)
  expect(await one(t.admin, 'select count(*)::int as n from consents where user_id = $1', [newcomer])).toEqual({ n: 2 })
  await expect(agree(null)).rejects.toThrow(/permission denied/)
})

test('staff are staff again once they agreed', async () => {
  const drafts = () => t.as(editor, (db) => one(db, "select private.has_role('{editor}') as yes"))
  expect(await drafts()).toEqual({ yes: false })
  await agree(editor)
  expect(await drafts()).toEqual({ yes: true })
})

test('somebody who does not agree can take the account away', async () => {
  await t.as(newcomer, (db) => db.query('select delete_my_account()'))
  expect(await one(t.admin, 'select count(*)::int as n from auth.users where id = $1', [newcomer])).toEqual({ n: 0 })
})

test('after a week only accounts that never agreed to anything go, and never staff or older accounts', async () => {
  const make = async (agreedTo: string | null, daysAgo: number, role: 'user' | 'editor' = 'user') => {
    const id = await t.makeUser(role, false)
    if (agreedTo) await t.admin.query('insert into consents (user_id, version) values ($1, $2)', [id, agreedTo])
    await t.admin.query("update auth.users set created_at = now() - make_interval(days => $2) where id = $1", [id, daysAgo])
    return id
  }
  // As if this had been running for a month.
  const { body } = await one<{ body: string }>(t.admin, "select pg_get_functiondef('private.remove_never_agreed()'::regprocedure) as body")
  await t.admin.exec(body.replace(/u\.created_at > '[^']+'::timestamptz/, "u.created_at > now() - interval '30 days'"))
  const gone = await make(null, 8)
  const kept = [await make(null, 6), await make('2026-12-27', 8), await make(PRIVACY_VERSION, 8), await make(null, 8, 'editor'), await make(null, 40)]
  await t.admin.query('select private.remove_never_agreed()')
  const { rows } = await t.admin.query<{ id: string }>('select id from auth.users where id = any($1)', [[gone, ...kept]])
  expect(rows.map(({ id }) => id).sort()).toEqual([...kept].sort())
  // Nobody can start it through the API.
  await expect(t.as(newcomer, (db) => db.query('select private.remove_never_agreed()'))).rejects.toThrow(/permission denied/)
})
