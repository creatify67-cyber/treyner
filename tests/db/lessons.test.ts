import { afterAll, beforeAll, expect, test } from 'vitest'
import { publishedExercise } from './content-helpers'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string, exercise: string
let count = 0

beforeAll(async () => {
  t = await createTestDb()
  ;[user, editor] = [await t.makeUser('user'), await t.makeUser('editor')]
  exercise = await publishedExercise(t, editor)
})
afterAll(() => t?.close())

const publish = (id: string) => (db: Db) => db.query("update lessons set status = 'published' where id = $1", [id])
const make = (figure: string | null = null, body: string | null = 'Body', online = true) =>
  t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(
      db,
      "insert into lessons (slug, exercise_id, main_muscles) values ($1, $2, '{quads}') returning id",
      [`lesson-${++count}`, figure],
    )
    for (const language of ['uz', 'ru', 'en']) {
      await db.query("insert into lesson_translations (lesson_id, language, title, body, review_status) values ($1, $2, 'Title', $3, $4)", [
        id,
        language,
        body,
        body ? 'reviewed' : 'draft',
      ])
    }
    if (online) await publish(id)(db)
    return id
  })
const statusOf = async (id: string) => (await one<{ status: string }>(t.admin, 'select status from lessons where id = $1', [id])).status
const visible = (who: string | null, id: string) =>
  t.as(who, async (db) => [
    (await db.query('select 1 from lessons where id = $1', [id])).rows.length,
    (await db.query('select 1 from lesson_translations where lesson_id = $1', [id])).rows.length,
  ])

test('visitors read published lessons, never drafts', async () => {
  const [online, draft] = [await make(exercise), await make(null, 'Body', false)]
  for (const who of [null, user]) {
    expect(await visible(who, online)).toEqual([1, 3])
    expect(await visible(who, draft)).toEqual([0, 0])
  }
  expect(await visible(editor, draft)).toEqual([1, 3])
})

test('a text cannot be marked reviewed without a body', async () => {
  const id = await make(null, null, false)
  await expect(
    t.as(editor, (db) => db.query("update lesson_translations set review_status = 'reviewed' where lesson_id = $1", [id])),
  ).rejects.toThrow(/reviewed_text_is_complete/)
  await expect(t.as(editor, publish(id))).rejects.toThrow(/lesson_incomplete/)
})

test('publishing needs the figure to be published too', async () => {
  const { id: draftExercise } = await t.as(editor, (db) =>
    one<{ id: string }>(db, "insert into exercises (slug, source) values ('lesson-draft', 'repdb') returning id"),
  )
  const id = await make(draftExercise, 'Body', false)
  await expect(t.as(editor, publish(id))).rejects.toThrow(/lesson_incomplete/)
})

test('an exercise that goes offline leaves its lesson up', async () => {
  const figure = await publishedExercise(t, editor)
  const id = await make(figure)
  await t.as(editor, (db) => db.query("update exercises set status = 'draft' where id = $1", [figure]))
  expect(await statusOf(id)).toBe('published')
  // And the lesson can still be edited meanwhile.
  await t.as(editor, (db) => db.query('update lessons set position = 3 where id = $1', [id]))
  expect(await statusOf(id)).toBe('published')
})

test('changing a reviewed text takes the lesson offline', async () => {
  const id = await make()
  await t.as(editor, (db) => db.query("update lesson_translations set title = 'New' where lesson_id = $1 and language = 'uz'", [id]))
  expect(await statusOf(id)).toBe('draft')
})

test('a text cannot be moved to another lesson', async () => {
  const [a, b] = [await make(), await make(null, 'Body', false)]
  await expect(
    t.as(editor, (db) => db.query('update lesson_translations set lesson_id = $2 where lesson_id = $1', [a, b])),
  ).rejects.toThrow(/cannot be moved|duplicate key/)
})

test('people cannot write lessons', async () => {
  const id = await make()
  await expect(t.as(user, (db) => db.query("insert into lessons (slug) values ('mine')"))).rejects.toThrow(/row-level security/)
  expect((await t.as(user, (db) => db.query("update lessons set slug = 'x' where id = $1 returning id", [id]))).rows).toEqual([])
})
