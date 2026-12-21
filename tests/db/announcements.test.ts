import { afterAll, beforeAll, expect, test } from 'vitest'
import { createTestDb, one, type Db, type TestDb } from './setup'

let t: TestDb
let user: string, editor: string

beforeAll(async () => {
  t = await createTestDb()
  ;[user, editor] = [await t.makeUser('user'), await t.makeUser('editor')]
})
afterAll(() => t?.close())

type Options = { audience?: string; starts?: string; ends?: string | null; languages?: string[]; publish?: boolean }
const publish = (id: string) => (db: Db) => db.query("update announcements set status = 'published' where id = $1", [id])

/** An announcement written by an editor. Times are SQL, such as "now() - interval '1 hour'". */
const make = ({ audience = 'everyone', starts = "now() - interval '1 hour'", ends = null, languages = ['uz', 'ru', 'en'], publish: online = true }: Options = {}) =>
  t.as(editor, async (db) => {
    const { id } = await one<{ id: string }>(
      db,
      `insert into announcements (audience, starts_at, ends_at) values ($1, ${starts}, ${ends ?? 'null'}) returning id`,
      [audience],
    )
    for (const language of languages) {
      await db.query(
        "insert into announcement_translations (announcement_id, language, title, body, review_status) values ($1, $2, $3, 'Body', 'reviewed')",
        [id, language, `Title ${language}`],
      )
    }
    if (online) await publish(id)(db)
    return id
  })

const current = (who: string | null) =>
  t.as(who, async (db) => (await db.query<{ id: string; texts: Record<string, object> }>('select id, texts from current_announcements')).rows)
const seen = async (who: string | null, id: string) => (await current(who)).some((row) => row.id === id)
const statusOf = async (id: string) =>
  (await one<{ status: string }>(t.admin, 'select status from announcements where id = $1', [id])).status

test('publishing needs reviewed text in all three languages', async () => {
  const id = await make({ languages: ['uz', 'ru'], publish: false })
  await expect(t.as(editor, publish(id))).rejects.toThrow(/announcement_incomplete/)
  await t.as(editor, (db) =>
    db.query("insert into announcement_translations (announcement_id, language, title) values ($1, 'en', 'Draft')", [id]),
  )
  await expect(t.as(editor, publish(id))).rejects.toThrow(/announcement_incomplete/)
  await t.as(editor, (db) => db.query("update announcement_translations set review_status = 'reviewed' where announcement_id = $1", [id]))
  await t.as(editor, publish(id))
  expect(await statusOf(id)).toBe('published')
})

test('everyone gets a current one with its three texts', async () => {
  const id = await make()
  for (const who of [null, user, editor]) {
    expect((await current(who)).find((row) => row.id === id)?.texts).toEqual({
      uz: { title: 'Title uz', body: 'Body' },
      ru: { title: 'Title ru', body: 'Body' },
      en: { title: 'Title en', body: 'Body' },
    })
  }
})

test('members and guests each get their own', async () => {
  const [members, guests] = [await make({ audience: 'members' }), await make({ audience: 'guests' })]
  expect([await seen(user, members), await seen(user, guests)]).toEqual([true, false])
  expect([await seen(null, members), await seen(null, guests)]).toEqual([false, true])
  // Staff can open both in the admin pages, but the banner treats them as members.
  expect([await seen(editor, members), await seen(editor, guests)]).toEqual([true, false])
})

test.each([
  ['a draft', { publish: false }],
  ['one for later', { starts: "now() + interval '1 hour'" }],
  ['one that is over', { starts: "now() - interval '2 hours'", ends: "now() - interval '1 hour'" }],
] as [string, Options][])('%s stays hidden from people, text included', async (_, options) => {
  const id = await make(options)
  for (const who of [null, user]) {
    expect(await seen(who, id)).toBe(false)
    const rows = await t.as(who, async (db) => [
      ...(await db.query('select id from announcements where id = $1', [id])).rows,
      ...(await db.query('select title from announcement_translations where announcement_id = $1', [id])).rows,
    ])
    expect(rows).toEqual([])
  }
  expect((await t.as(editor, (db) => db.query('select id from announcements where id = $1', [id]))).rows).toHaveLength(1)
  expect(await seen(editor, id)).toBe(false)
})

test('changing a reviewed text takes it offline', async () => {
  const id = await make()
  await t.as(editor, (db) => db.query("update announcement_translations set body = 'New' where announcement_id = $1 and language = 'ru'", [id]))
  expect(await statusOf(id)).toBe('draft')
})

test('changing it and marking it reviewed in one save keeps it online', async () => {
  const id = await make()
  await t.as(editor, (db) =>
    db.query("update announcement_translations set body = 'New', review_status = 'reviewed' where announcement_id = $1 and language = 'ru'", [id]),
  )
  expect(await statusOf(id)).toBe('published')
})

test('it cannot end before it starts', async () => {
  await expect(make({ ends: "now() - interval '2 hours'", publish: false })).rejects.toMatchObject({ code: '23514' })
})

test('people cannot write announcements', async () => {
  const id = await make()
  await expect(t.as(user, (db) => db.query('insert into announcements default values'))).rejects.toThrow(/row-level security/)
  expect((await t.as(user, (db) => db.query("update announcements set audience = 'guests' where id = $1 returning id", [id]))).rows).toEqual([])
  await expect(t.as(null, (db) => db.query('update announcements set audience = null'))).rejects.toThrow(/permission denied/)
})
