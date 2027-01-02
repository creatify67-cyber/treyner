import { createHash } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

// The codes the Telegram bot sends. The site reaches them with the public key, so a pass guards them.
let t: TestDb
const pass = 'the pass of the site'
let request: string, person: { id: string; name: string; username: string | null }

beforeAll(async () => {
  t = await createTestDb()
  await t.asService((db) => db.query('select set_telegram_pass($1)', [createHash('sha256').update(pass).digest('hex')]))
})
beforeEach(() => {
  request = crypto.randomUUID()
  person = { id: String(Math.floor(1e9 + Math.random() * 1e9)), name: 'Ali', username: 'ali' }
})
afterAll(() => t?.close())

const code = (value: string, who = person, asked = request, by = pass) =>
  t.as(null, async (db) => (await one<{ r: string }>(db, 'select telegram_code($1, $2, $3, $4, $5, $6) as r', [by, asked, who.id, who.name, who.username, value])).r)
const answer = (value: string, asked = request, by = pass) =>
  t.as(null, async (db) => (await one<{ r: unknown }>(db, 'select telegram_answer($1, $2, $3) as r', [by, asked, value])).r)
const age = (minutes: number) =>
  t.admin.query("update private.telegram_codes set sent_at = sent_at - $1 * interval '1 minute' where request = $2", [minutes, request])

test('the right code says who it was sent to, once', async () => {
  expect(await code('a')).toBe('sent')
  expect(await answer('b')).toEqual({ status: 'wrong' })
  expect(await answer('a')).toEqual({ status: 'right', person })
  expect(await answer('a')).toEqual({ status: 'old' })
})

test('a code works only where it was asked for', async () => {
  await code('a')
  expect(await answer('a', crypto.randomUUID())).toEqual({ status: 'old' })
  expect(await answer('a')).toMatchObject({ status: 'right' })
})

test('a code is over after five minutes, and a new one takes its place', async () => {
  await code('a')
  await age(6)
  expect(await answer('a')).toEqual({ status: 'old' })
  await code('b')
  expect(await answer('a')).toEqual({ status: 'wrong' })
  expect(await answer('b')).toMatchObject({ status: 'right' })
})

test('after five wrong answers even the right one is refused, until a new code', async () => {
  await code('a')
  for (let n = 0; n < 5; n += 1) expect(await answer('x')).toEqual({ status: 'wrong' })
  expect(await answer('a')).toEqual({ status: 'old' })
  await code('b')
  expect(await answer('b')).toMatchObject({ status: 'right' })
})

test('one person gets at most five codes in ten minutes, however many pages ask', async () => {
  for (let n = 0; n < 5; n += 1) expect(await code('a', person, crypto.randomUUID())).toBe('sent')
  expect(await code('a')).toBe('wait')
  expect(await answer('a')).toEqual({ status: 'old' })
  expect(await code('a', { ...person, id: '7' })).toBe('sent')
})

test('asking again for the same page counts too', async () => {
  for (let n = 0; n < 5; n += 1) expect(await code(`${n}`)).toBe('sent')
  expect(await code('5')).toBe('wait')
  expect(await answer('4')).toMatchObject({ status: 'right' })
})

test('somebody else cannot take over a page that already has a code, nor use it after', async () => {
  await code('a')
  expect(await code('b', { ...person, id: '8' })).toBe('taken')
  expect(await answer('a')).toMatchObject({ status: 'right', person })
  expect(await code('b', { ...person, id: '8' })).toBe('taken')
})

test('without the pass nothing is told and nothing is kept', async () => {
  await expect(code('a', person, request, 'guess')).rejects.toThrow(/not allowed/)
  await code('a')
  await expect(answer('a', request, 'guess')).rejects.toThrow(/not allowed/)
  await expect(t.as(null, (db) => db.query('select telegram_answer(null, $1, $2)', [request, 'a']))).rejects.toThrow(/not allowed/)
  await expect(t.as(null, (db) => db.query("select set_telegram_pass('00')"))).rejects.toThrow(/permission denied/)
  const user = await t.makeUser('admin')
  for (const sql of ["select set_telegram_pass('00')", `select telegram_answer('${pass}', '${request}', 'a')`, 'select * from private.telegram_codes']) {
    await expect(t.as(user, (db) => db.query(sql)), sql).rejects.toThrow(/permission denied/)
  }
  await expect(t.as(null, (db) => db.query('select * from private.telegram_pass'))).rejects.toThrow(/permission denied/)
})

test('before the pass is set, even an empty one opens nothing', async () => {
  const fresh = await createTestDb()
  await expect(fresh.as(null, (db) => db.query("select telegram_answer('', 'x', 'y')"))).rejects.toThrow(/not allowed/)
  await fresh.close()
})

test('names and codes do not stay', async () => {
  await code('a')
  await age(11)
  await code('a', { ...person, id: '9' }, crypto.randomUUID())
  expect(await one(t.admin, 'select count(*)::int as n from private.telegram_codes where request = $1', [request])).toEqual({ n: 0 })
})
