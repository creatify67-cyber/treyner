import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string

beforeAll(async () => {
  t = await createTestDb()
  user = await t.makeUser('user')
  editor = await t.makeUser('editor')
})
afterAll(() => t?.close())

const upload = (who: string | null, bucket: string) =>
  t.as(who, (db) =>
    db.query('insert into storage.objects (bucket_id, name) values ($1, $2)', [bucket, crypto.randomUUID()]),
  )

const visible = (who: string | null) =>
  t.as(who, async (db) => (await db.query('select 1 from storage.objects')).rows.length)

test('the art bucket serves images by address', async () => {
  expect(await one(t.admin, "select public, allowed_mime_types from storage.buckets where id = 'exercise-art'")).toEqual({
    public: true,
    allowed_mime_types: ['image/webp', 'image/png', 'image/jpeg'],
  })
})

test('editors upload art, and only into the art bucket', async () => {
  await upload(editor, 'exercise-art')
  await t.admin.query("insert into storage.buckets (id, name) values ('other', 'other')")
  await expect(upload(editor, 'other')).rejects.toThrow(/row-level security/)
})

test('users and visitors cannot upload or list art', async () => {
  for (const who of [user, null]) {
    await expect(upload(who, 'exercise-art')).rejects.toThrow(/row-level security/)
    expect(await visible(who)).toBe(0)
  }
  expect(await visible(editor)).toBeGreaterThan(0)
})
