import { afterAll, beforeAll, expect, test } from 'vitest'
import { mergeSources } from '../../src/lib/import/merge'
import { seedExercises, type SeedDb } from '../../src/lib/import/seed'
import type { RepDbExercise } from '../../src/lib/import/types'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let seedDb: SeedDb
let editor: string

const entry = (id: string): RepDbExercise => ({
  id,
  name_en: id,
  category: 'strength',
  force_type: 'push',
  difficulty: 'beginner',
  primary_muscles: ['triceps_brachii'],
  instructions_en: ['Go.'],
  tips_en: ['a', 'b', 'c'],
  images: { flat: ['start', 'peak'] },
  met: 3.5,
})
const items = mergeSources(['one', 'two', 'three'].map(entry), [], {}).map((item) => ({
  ...item,
  forLaunch: item.slug === 'one',
}))

beforeAll(async () => {
  t = await createTestDb()
  editor = await t.makeUser('editor')
  seedDb = {
    importBatch: (batch) =>
      t.asService(async (db) =>
        (await one<{ n: number }>(db, 'select import_exercises($1::jsonb) as n', [JSON.stringify(batch)])).n,
      ),
  }
})
afterAll(() => t?.close())

test('imports drafts with English text, and a second run keeps an editor’s changes', async () => {
  expect(await seedExercises(seedDb, items, 2)).toEqual({ inserted: 3, skipped: 0 })
  const row = await one(
    t.admin,
    `select e.status, e.level, e.met::float as met, e.primary_muscles, e.art_frames, x.name, x.cues, x.review_status
     from exercises e join exercise_translations x on x.exercise_id = e.id and x.language = 'en'
     where e.slug = 'one'`,
  )
  expect(row).toEqual({
    status: 'draft',
    level: 'beginner',
    met: 3.5,
    primary_muscles: ['triceps'],
    art_frames: ['repdb/one-start.webp', 'repdb/one-peak.webp'],
    name: 'one',
    cues: ['a', 'b', 'c'],
    review_status: 'draft',
  })

  await t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(db, "select id from exercises where slug = 'one'")
    await db.query("insert into exercise_translations (exercise_id, language, name) values ($1, 'uz', 'Bir')", [id])
    await db.query("update exercise_translations set name = 'Edited' where exercise_id = $1 and language = 'en'", [id])
    await db.query("update exercises set slug = 'renamed' where id = $1", [id])
  })

  expect(await seedExercises(seedDb, items, 2)).toEqual({ inserted: 0, skipped: 3 })
  const names = await t.admin.query(
    "select language, name from exercise_translations x join exercises e on e.id = x.exercise_id where slug = 'renamed' order by language",
  )
  expect(names.rows).toEqual([
    { language: 'uz', name: 'Bir' },
    { language: 'en', name: 'Edited' },
  ])
})

test('marks the launch set', async () => {
  const { rows } = await t.admin.query('select source_id from exercises where for_launch')
  expect(rows).toEqual([{ source_id: 'one' }])
})

test('only our scripts can run the import', async () => {
  const admin = await t.makeUser('admin')
  for (const who of [null, editor, admin]) {
    await expect(t.as(who, (db) => db.query("select import_exercises('[]')"))).rejects.toThrow(
      /permission denied/,
    )
  }
})

test('photos from free-exercise-db cannot be published', async () => {
  await t.admin.query(
    "insert into exercises (slug, source, source_id, art_source, art_frames) values ('photo', 'free-exercise-db', 'Photo', 'free-exercise-db', '{a.jpg}')",
  )
  await t.admin.query(
    `insert into exercise_translations (exercise_id, language, name, cues, common_mistake, breathing_cue, review_status)
     select id, l, 'n', '{a,b,c}', 'm', 'b', 'reviewed' from exercises, unnest(enum_range(null::app_language)) l where slug = 'photo'`,
  )
  await expect(
    t.as(editor, (db) => db.query("update exercises set status = 'published' where slug = 'photo'")),
  ).rejects.toThrow(/exercise_incomplete/)
})
