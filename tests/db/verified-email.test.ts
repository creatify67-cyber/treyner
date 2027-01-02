import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { createTestDb, one, type TestDb } from './setup'

let t: TestDb
let person: string
const mail = () => `${crypto.randomUUID()}@example.test`
const add = (provider: string, data: object) => t.admin.query('insert into auth.identities (user_id, provider, identity_data) values ($1, $2, $3)', [person, provider, data])
const take = () => t.as(person, (db) => one<{ took: boolean }>(db, 'select take_verified_email() as took'))
const account = () => one<{ email: string | null; confirmed: boolean }>(t.admin, 'select email, email_confirmed_at is not null as confirmed from auth.users where id = $1', [person])

beforeAll(async () => {
  t = await createTestDb()
})
beforeEach(async () => {
  person = (await one<{ id: string }>(t.admin, 'insert into auth.users (email) values (null) returning id')).id
  await add('custom:telegram', { sub: '1', email: '', email_verified: false })
})
afterAll(() => t?.close())

test('the verified email of Google becomes the account’s', async () => {
  const email = mail()
  await add('google', { email: email.toUpperCase(), email_verified: true })
  expect(await take()).toEqual({ took: true })
  expect(await account()).toEqual({ email, confirmed: true })
})

test('an email nobody verified, or none at all, changes nothing', async () => {
  expect(await take()).toEqual({ took: false })
  await add('google', { email: mail(), email_verified: false })
  expect(await take()).toEqual({ took: false })
  expect(await account()).toEqual({ email: null, confirmed: false })
})

test('an email of another account is left to that account', async () => {
  const email = mail()
  await t.admin.query('insert into auth.users (email) values ($1)', [email])
  await add('google', { email, email_verified: true })
  expect(await take()).toEqual({ took: false })
  expect((await account()).email).toBeNull()
})

test('an account that has an email keeps it', async () => {
  const mine = mail()
  await t.admin.query('update auth.users set email = $2 where id = $1', [person, mine])
  await add('google', { email: mail(), email_verified: true })
  expect(await take()).toEqual({ took: false })
  expect((await account()).email).toBe(mine)
  await expect(t.as(null, (db) => db.query('select take_verified_email()'))).rejects.toThrow(/permission denied/)
})
