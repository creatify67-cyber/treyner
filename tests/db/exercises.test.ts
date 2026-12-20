import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  editor = await t.makeUser('editor')
})
afterAll(() => t?.close())

const languages = ['uz', 'ru', 'en']
let count = 0

/** Adds a draft exercise as an editor, with reviewed text in the given languages. */
async function addExercise({ reviewed = languages, art = ['a.webp', 'b.webp'] } = {}) {
  const slug = `exercise-${++count}`
  return t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(
      db,
      "insert into exercises (slug, source, source_id, art_frames) values ($1, 'repdb', $1, $2) returning id",
      [slug, art],
    )
    for (const language of reviewed) {
      await db.query(
        `insert into exercise_translations
           (exercise_id, language, name, cues, common_mistake, breathing_cue, review_status)
         values ($1, $2, 'Name', '{a,b,c}', 'Mistake', 'Breathe', 'reviewed')`,
        [id, language],
      )
    }
    return id
  })
}

const publish = (id: string) =>
  t.as(editor, (db) => db.query("update exercises set status = 'published' where id = $1", [id]))

const statusOf = async (id: string) =>
  (await one<{ status: string }>(t.admin, 'select status from exercises where id = $1', [id])).status

const translation = (id: string, language = 'uz') =>
  one<{ name: string; review_status: string }>(
    t.admin,
    'select name, review_status from exercise_translations where exercise_id = $1 and language = $2',
    [id, language],
  )

const seenBy = (who: string | null, id: string) =>
  t.as(who, async (db: Db) => ({
    exercises: (await db.query('select 1 from exercises where id = $1', [id])).rows.length,
    texts: (await db.query('select 1 from exercise_translations where exercise_id = $1', [id])).rows
      .length,
  }))

test('publish succeeds when complete', async () => {
  const id = await addExercise()
  await publish(id)
  expect(await statusOf(id)).toBe('published')
})

test('publish fails with two reviewed languages', async () => {
  const id = await addExercise({ reviewed: ['uz', 'ru'] })
  await expect(publish(id)).rejects.toThrow(/exercise_incomplete/)
  expect(await statusOf(id)).toBe('draft')
})

test.each([{ art: [] }, { art: [' '] }])('publish fails without art: $art', async ({ art }) => {
  const id = await addExercise({ art })
  await expect(publish(id)).rejects.toThrow(/exercise_incomplete/)
})

test('an exercise cannot be added already published', async () => {
  await expect(
    t.as(editor, (db) =>
      db.query(
        "insert into exercises (slug, source, source_id, art_frames, status) values ('x', 'repdb', 'x', '{a}', 'published')",
      ),
    ),
  ).rejects.toThrow(/exercise_incomplete/)
})

test.each([
  "cues = '{a,b}'",
  "cues = '{a,b,\" \"}'",
  "name = ' '",
  "common_mistake = ''",
  'breathing_cue = null',
])('incomplete text cannot be marked reviewed: %s', async (change) => {
  const id = await addExercise()
  await expect(
    t.as(editor, (db) =>
      db.query(
        `update exercise_translations set ${change}, review_status = 'reviewed'
         where exercise_id = $1 and language = 'uz'`,
        [id],
      ),
    ),
  ).rejects.toThrow(/reviewed_text_is_complete/)
})

test('signed-out visitor and user see only published exercises', async () => {
  const draft = await addExercise()
  const live = await addExercise()
  await publish(live)
  for (const who of [null, user]) {
    expect(await seenBy(who, draft)).toEqual({ exercises: 0, texts: 0 })
    expect(await seenBy(who, live)).toEqual({ exercises: 1, texts: 3 })
  }
  expect(await seenBy(editor, draft)).toEqual({ exercises: 1, texts: 3 })
})

test('a deleted exercise disappears for users and its text with it', async () => {
  const id = await addExercise()
  await publish(id)
  await t.as(editor, (db) => db.query('update exercises set deleted_at = now() where id = $1', [id]))
  expect(await seenBy(null, id)).toEqual({ exercises: 0, texts: 0 })
})

test('editing a reviewed translation returns both it and the exercise to draft', async () => {
  const id = await addExercise()
  await publish(id)
  await t.as(editor, (db) =>
    db.query(
      "update exercise_translations set name = 'Changed' where exercise_id = $1 and language = 'uz'",
      [id],
    ),
  )
  expect(await translation(id)).toEqual({ name: 'Changed', review_status: 'draft' })
  expect(await statusOf(id)).toBe('draft')
})

test('editing and reviewing in one save keeps the exercise published', async () => {
  const id = await addExercise()
  await publish(id)
  await t.as(editor, (db) =>
    db.query(
      `update exercise_translations
       set name = 'Fixed', review_status = 'reviewed'
       where exercise_id = $1 and language = 'uz'`,
      [id],
    ),
  )
  expect(await translation(id)).toEqual({ name: 'Fixed', review_status: 'reviewed' })
  expect(await statusOf(id)).toBe('published')
})

test('a translation cannot be moved to another exercise', async () => {
  const from = await addExercise()
  const to = await addExercise({ reviewed: [] })
  await expect(
    t.as(editor, (db) =>
      db.query('update exercise_translations set exercise_id = $1 where exercise_id = $2', [to, from]),
    ),
  ).rejects.toThrow(/cannot be moved/)
})

test('user cannot insert or update exercises', async () => {
  const id = await addExercise()
  await publish(id)
  await expect(
    t.as(user, (db) => db.query("insert into exercises (slug, source) values ('hack', 'repdb')")),
  ).rejects.toThrow(/row-level security/)
  await t.as(user, (db) => db.query("update exercises set slug = 'hack' where id = $1", [id]))
  await t.as(user, (db) => db.query("update exercise_translations set name = 'hack' where exercise_id = $1", [id]))
  expect((await translation(id)).name).toBe('Name')
  expect(await statusOf(id)).toBe('published')
})

test('disabled editor loses write access', async () => {
  const id = await addExercise()
  const disabled = await t.makeUser('editor')
  await t.admin.query('update account_flags set disabled = true where user_id = $1', [disabled])
  await t.as(disabled, (db) => db.query("update exercises set category = 'hack' where id = $1", [id]))
  expect(await one(t.admin, 'select category from exercises where id = $1', [id])).toEqual({
    category: null,
  })
})

test('nobody hard-deletes exercises through the app', async () => {
  for (const who of [null, user, editor]) {
    await expect(t.as(who, (db) => db.query('delete from exercises'))).rejects.toThrow(
      /permission denied/,
    )
  }
})

test('saving changes updated_at', async () => {
  const id = await addExercise()
  const read = () =>
    one<{ updated_at: Date }>(t.admin, 'select updated_at from exercises where id = $1', [id])
  const before = (await read()).updated_at.getTime()
  await new Promise((resolve) => setTimeout(resolve, 5))
  await t.as(editor, (db) => db.query("update exercises set category = 'core' where id = $1", [id]))
  expect((await read()).updated_at.getTime()).toBeGreaterThan(before)
})
