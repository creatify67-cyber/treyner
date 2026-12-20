import { afterAll, beforeAll, expect, test } from 'vitest'
import { searchKey } from '@/lib/exercises/search'
import { translationStatus, type TranslationText } from '@/lib/exercises/translation-status'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  editor = await t.makeUser('editor')
})
afterAll(() => t?.close())

const addExercise = async (slug: string) =>
  (await one<{ id: string }>(t.admin, "insert into exercises (slug, source) values ($1, 'treyner') returning id", [slug])).id

test.each(["Qo'l Press", 'QOʻL-press', 'qo‘l  press', 'Планка на ЛОКТЯХ', 'Отжимания ещё', 'a/b (c) 100%_x', ' '])(
  'the database and the app search the same way: %j',
  async (text) => {
    const { key } = await one<{ key: string }>(t.admin, 'select private.search_key($1) as key', [text])
    expect(key).toBe(searchKey(text))
  },
)

const full: TranslationText = {
  name: 'Planka',
  cues: ['a', 'b', 'c'],
  common_mistake: 'Mistake',
  breathing_cue: 'Breathe',
  review_status: 'draft',
}

test.each<[string, TranslationText | null]>([
  ['missing', null],
  ['incomplete', { ...full, cues: ['a', 'b'] }],
  ['incomplete', { ...full, cues: ['a', 'b', ' '] }],
  ['incomplete', { ...full, breathing_cue: null }],
  ['needs-review', full],
  ['reviewed', { ...full, review_status: 'reviewed' }],
])('the overview and the app agree on what is %s', async (state, text) => {
  const id = await addExercise(`s-${crypto.randomUUID()}`)
  if (text) {
    await t.admin.query(
      `insert into exercise_translations (exercise_id, language, name, cues, common_mistake, breathing_cue, review_status)
       values ($1, 'uz', $2, $3, $4, $5, $6)`,
      [id, text.name, text.cues, text.common_mistake, text.breathing_cue, text.review_status],
    )
  }
  expect(translationStatus(text)).toBe(state)
  const row = await t.as(editor, (db) =>
    one(db, 'select state_uz, state_ru, name_uz from exercise_overview where id = $1', [id]),
  )
  expect(row).toEqual({ state_uz: state, state_ru: 'missing', name_uz: text?.name ?? null })
})

test('the overview hides drafts from users, deleted ones from everyone, and everything from visitors', async () => {
  const draft = await addExercise('hidden-draft')
  const gone = await addExercise('gone')
  await t.admin.query('update exercises set deleted_at = now() where id = $1', [gone])
  const seen = (who: string, id: string) =>
    t.as(who, async (db) => (await db.query('select 1 from exercise_overview where id = $1', [id])).rows.length)
  expect(await seen(editor, draft)).toBe(1)
  expect(await seen(user, draft)).toBe(0)
  expect(await seen(editor, gone)).toBe(0)
  await expect(t.as(null, (db) => db.query('select 1 from exercise_overview'))).rejects.toThrow(/permission denied/)
})

test('a save based on an old version changes nothing', async () => {
  const id = await addExercise('versions')
  const version = async () =>
    (await one<{ v: string }>(t.admin, 'select updated_at::text as v from exercises where id = $1', [id])).v
  const save = (level: string, seen: string) =>
    t.as(editor, async (db) =>
      (await db.query('update exercises set level = $1 where id = $2 and updated_at = $3::timestamptz', [level, id, seen]))
        .affectedRows,
    )
  const opened = await version()
  await new Promise((resolve) => setTimeout(resolve, 5))
  expect(await save('beginner', opened)).toBe(1)
  expect(await save('advanced', opened)).toBe(0)
  expect(await one(t.admin, 'select level from exercises where id = $1', [id])).toEqual({ level: 'beginner' })
})

test('publishing state alone does not count as an edit', async () => {
  const id = await addExercise('status-only')
  const read = () => one<{ v: string }>(t.admin, 'select updated_at::text as v from exercises where id = $1', [id])
  const before = await read()
  await new Promise((resolve) => setTimeout(resolve, 5))
  await t.as(editor, (db) => db.query("update exercises set status = 'draft' where id = $1", [id]))
  expect(await read()).toEqual(before)
})
