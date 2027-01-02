import { afterAll, beforeAll, expect, test } from 'vitest'
import { publishedExercise } from './content-helpers'
import { createTestDb, one, type Db, type TestDb } from './setup'

// "Sign in with Treyner": a token another app holds carries the person's own id and database role, so
// everything here is about what such a token must not open, however much the person themselves may do.

let t: TestDb
let person: string, other: string, admin: string, exercise: string
const today = new Date().toISOString().slice(0, 10)
const long = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10)

const train = (who: string, day: string) =>
  t.as(who, (db) =>
    db.query('select public.save_workout_log($1::jsonb)', [
      JSON.stringify({
        id: crypto.randomUUID(), title: 'Push', startedAt: `${day}T06:00:00Z`, localDate: day, durationSeconds: 1230, kcal: 100,
        exercises: [{ position: 0, exerciseId: exercise, repsDone: 10 }, { position: 1, exerciseId: exercise, skipped: true }],
      }),
    ]),
  )
const share = (who: string, app: string, training: boolean) =>
  t.as(who, (db) =>
    db.query('insert into app_sharing (user_id, app, training) values ($1, $2, $3) on conflict (user_id, app) do update set training = excluded.training', [who, app, training]),
  )
const training = async (who: string, app: { client: string; session: string }) =>
  (await t.asApp(who, app, (db) => one<{ d: Record<string, unknown> | null }>(db, "select my_training('2020-01-01') as d"))).d

/** Every row, or "denied" when the database does not even let the question be asked. */
const rowsSeen = async (db: Db, table: string) => {
  const { rows } = await db.query<{ n: number }>(`select count(*)::int as n from ${table}`)
  return rows[0].n
}
const attempt = (work: Promise<unknown>) => work.then(() => 'allowed', (error: Error) => (/permission denied|row-level security|not allowed|not signed in/.test(error.message) ? 'denied' : error.message))

beforeAll(async () => {
  t = await createTestDb()
  ;[person, other, admin] = [await t.makeUser('user'), await t.makeUser('user'), await t.makeUser('admin')]
  exercise = await publishedExercise(t, await t.makeUser('editor'))
  for (const who of [person, admin]) {
    await train(who, today)
    await train(who, long)
    await t.admin.query("insert into body_metrics (user_id, date, weight_kg, edited_at) values ($1, '2026-12-20', 70, now())", [who])
  }
  await train(other, today)
})
afterAll(() => t?.close())

test.each(['person', 'admin'] as const)('the token of an app reads no table and no view, not even for an %s who gave a code', async (kind) => {
  const who = { person, admin }[kind]
  const app = await t.allowApp(who)
  await share(who, app.client, true)
  const { rows } = await t.admin.query<{ name: string }>(
    "select oid::regclass::text as name from pg_class where relkind in ('r', 'v', 'm', 'p', 'f') and (relnamespace = 'public'::regnamespace or oid = 'storage.objects'::regclass)",
  )
  expect(rows.length).toBeGreaterThan(20)
  await t.admin.query("insert into storage.objects (bucket_id, name) values ('exercise-art', $1)", [crypto.randomUUID()])
  for (const { name } of rows) {
    // One question per transaction, because a refusal ends it.
    const seen = await t.asApp(who, app, (db) => rowsSeen(db, name)).catch((error: Error) => error.message)
    expect(seen === 0 || /permission denied/.test(String(seen)), `${name}: ${seen}`).toBe(true)
  }
  // The same questions do find something when the person asks, so the test above means something.
  expect(await t.as(who, (db) => rowsSeen(db, 'workout_logs'))).toBe(2)
  if (kind === 'admin') expect(await t.as(who, (db) => rowsSeen(db, 'profiles'))).toBeGreaterThan(3)
})

test('the token of an app changes nothing, not even for an admin', async () => {
  const app = await t.allowApp(admin)
  const { rows } = await t.admin.query<{ name: string; column: string }>(
    `select c.oid::regclass::text as name, (select a.attname from pg_attribute a where a.attrelid = c.oid and a.attnum > 0
       and has_column_privilege('authenticated', c.oid, a.attnum, 'update') order by a.attnum limit 1) as column
     from pg_class c where c.relkind = 'r' and c.relnamespace = 'public'::regnamespace`,
  )
  for (const { name, column } of rows) {
    const changed = async (sql: string) => t.asApp(admin, app, async (db) => (await db.query(sql)).affectedRows ?? 0).catch(() => 0)
    if (column) expect(await changed(`update ${name} set ${column} = ${column}`), name).toBe(0)
    expect(await changed(`delete from ${name}`), name).toBe(0)
  }
})

// Every function the API offers to signed-in people, and how it is called here. A new one has to be added, and thought about.
const functions: Record<string, { sql: string; app: 'denied' | 'nothing' | 'shared' | 'harmless' }> = {
  admin_audit: { sql: 'select * from admin_audit(null, null, null, 1)', app: 'denied' },
  admin_dashboard: { sql: 'select admin_dashboard(7)', app: 'denied' },
  admin_user: { sql: "select admin_user('00000000-0000-0000-0000-000000000000')", app: 'denied' },
  admin_users: { sql: 'select * from admin_users(null, null, null, 1)', app: 'denied' },
  agree: { sql: "select agree('2027-01-02')", app: 'denied' },
  create_training_link: { sql: 'select create_training_link()', app: 'denied' },
  delete_my_account: { sql: 'select delete_my_account()', app: 'denied' },
  export_users: { sql: 'select export_users()', app: 'denied' },
  my_access: { sql: 'select * from my_access()', app: 'nothing' },
  my_training: { sql: "select my_training('2020-01-01')", app: 'shared' },
  note_visit: { sql: `select note_visit('${today}')`, app: 'denied' },
  replace_plan_days: { sql: "select replace_plan_days(gen_random_uuid(), now(), '{}')", app: 'harmless' },
  replace_workout_items: { sql: "select replace_workout_items(gen_random_uuid(), now(), '[]')", app: 'harmless' },
  save_answers: { sql: `select save_answers('{"editedAt":"2027-01-01T00:00:00Z","goal":"stay-fit","focusAreas":[],"equipment":[],"language":"uz"}')`, app: 'harmless' },
  save_body_metric: { sql: `select save_body_metric('{"date":"2026-12-21","weightKg":70,"editedAt":"2026-12-21T00:00:00Z"}')`, app: 'denied' },
  save_user_plan: { sql: `select save_user_plan('{"id":"00000000-0000-0000-0000-000000000001","kind":"personal","startDate":"2027-01-01","titles":{"uz":"a","ru":"a","en":"a"},"days":[null],"editedAt":"2027-01-01T00:00:00Z"}')`, app: 'denied' },
  save_workout_log: { sql: `select save_workout_log('{"id":"00000000-0000-0000-0000-000000000002","title":"x","startedAt":"${today}T06:00:00Z","localDate":"${today}","durationSeconds":1,"kcal":1}')`, app: 'denied' },
  set_staff_code_required: { sql: 'select set_staff_code_required(false)', app: 'denied' },
  // Opens with a code the app does not have; anybody may ask.
  shared_training: { sql: "select shared_training('x', '2020-01-01')", app: 'harmless' },
  take_verified_email: { sql: 'select take_verified_email()', app: 'denied' },
  trained_exercises: { sql: "select * from trained_exercises('2020-01-01')", app: 'nothing' },
}

test('every function of the API refuses the token of an app, except the one made for it', async () => {
  const { rows } = await t.admin.query<{ name: string }>(
    `select distinct p.proname as name from pg_proc p where p.pronamespace = 'public'::regnamespace
     and has_function_privilege('authenticated', p.oid, 'execute') order by 1`,
  )
  expect(rows.map(({ name }) => name)).toEqual(Object.keys(functions).sort())
  const app = await t.allowApp(admin)
  const before = await one(t.admin, 'select md5(string_agg(p::text, $1 order by p.id)) as all from profiles p', [','])
  for (const [name, { sql, app: expected }] of Object.entries(functions)) {
    if (expected === 'denied') expect(await attempt(t.asApp(admin, app, (db) => db.query(sql))), name).toBe('denied')
    if (expected === 'nothing') expect((await t.asApp(admin, app, (db) => db.query(sql))).rows, name).toEqual([])
    if (expected === 'harmless') expect(Object.values((await t.asApp(admin, app, (db) => db.query<object>(sql))).rows[0]).filter(Boolean), name).toEqual([])
  }
  expect(await one(t.admin, 'select md5(string_agg(p::text, $1 order by p.id)) as all from profiles p', [','])).toEqual(before)
})

test('somebody who signed in to an app and did not share workouts shares none', async () => {
  const app = await t.allowApp(person)
  // Nothing chosen counts as no.
  expect(await training(person, app)).toEqual({ sharing: false })
  await share(person, app.client, false)
  expect(await training(person, app)).toEqual({ sharing: false })
})

test('sharing can be switched on and off later, and the app stays signed in', async () => {
  const app = await t.allowApp(person)
  await share(person, app.client, true)
  const shared = await training(person, app)
  expect(Object.keys(shared ?? {}).sort()).toEqual(['daysPerWeek', 'exercises', 'sharing', 'workouts'])
  // Only the last 90 days, without skipped exercises.
  expect(shared).toMatchObject({ sharing: true, workouts: [{ day: today, minutes: 21 }] })
  expect((shared?.exercises as object[]).map((done) => Object.keys(done).sort())).toEqual([['day', 'helpers', 'main']])
  await share(person, app.client, false)
  expect(await training(person, app)).toEqual({ sharing: false })
  await share(person, app.client, true)
  expect(await training(person, app)).toMatchObject({ sharing: true })
})

test('sharing with one app says nothing about another, and nobody shares for somebody else', async () => {
  const [first, second] = [await t.allowApp(person), await t.allowApp(person)]
  await share(person, first.client, true)
  expect(await training(person, second)).toEqual({ sharing: false })
  // The session of one app with the name of another.
  expect(await training(person, { client: second.client, session: first.session })).toBeNull()
  const theirs = await t.allowApp(other, first.client)
  expect(await training(other, theirs)).toEqual({ sharing: false })
  await expect(t.as(person, (db) => db.query('insert into app_sharing (user_id, app, training) values ($1, $2, true)', [other, first.client]))).rejects.toThrow(/row-level security/)
  expect(await t.as(other, (db) => rowsSeen(db, 'app_sharing'))).toBe(0)
  // An app cannot switch itself on.
  await expect(t.asApp(other, theirs, (db) => db.query('insert into app_sharing (user_id, app, training) values ($1, $2, true)', [other, first.client]))).rejects.toThrow(/row-level security/)
})

test('a token stops working at once when the app is disconnected or the account is disabled', async () => {
  const app = await t.allowApp(other)
  await share(other, app.client, true)
  expect(await training(other, app)).toMatchObject({ sharing: true })
  await t.admin.query('update account_flags set disabled = true where user_id = $1', [other])
  expect(await training(other, app)).toBeNull()
  await t.admin.query('update account_flags set disabled = false where user_id = $1', [other])
  // Supabase removes the app's sessions when somebody disconnects it.
  await t.admin.query('delete from auth.sessions where id = $1', [app.session])
  expect(await training(other, app)).toBeNull()
})

test('the person’s own token is not an app, and a visitor has nothing to ask', async () => {
  expect(await t.as(person, (db) => one(db, "select my_training('2020-01-01') as d"))).toEqual({ d: null })
  await expect(t.as(null, (db) => db.query("select my_training('2020-01-01')"))).rejects.toThrow(/permission denied/)
})
