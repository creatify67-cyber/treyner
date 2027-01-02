import { createPublicKey, verify } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'
import { answerUpdate, type Outside, type Update } from '@/lib/telegram/bot'
import { codeHash, databasePass, idToken, publicKey, webhookSecret } from '@/lib/telegram/keys'
import { newSecret, readStart, requestOf, startOf } from '@/lib/telegram/request'

type Sent = { text: string; reply_markup: { inline_keyboard: Record<string, unknown>[][] } }
let member: () => unknown
const calls: [string, Record<string, unknown>][] = []
const newCode = vi.fn<Outside['newCode']>()
const outside: Outside = {
  call: async (method, body) => {
    calls.push([method, body as Record<string, unknown>])
    return method === 'getChatMember' ? member() : {}
  },
  text: async (locale, key) => `${locale}:${key}`,
  newCode,
  site: 'https://example.test',
}
const sent = () => calls.filter(([method]) => method === 'sendMessage').map(([, body]) => body as unknown as Sent)
const buttons = () => sent().flatMap((message) => message.reply_markup.inline_keyboard.flat())

const start = startOf('ru', requestOf(newSecret()))
const ali = { id: 5, first_name: 'Ali', last_name: 'Valiyev', username: 'ali', language_code: 'en' }
const chat = { id: 5, type: 'private' }
const write = (text: string, over: object = {}): Update => ({ message: { text, from: ali, chat, ...over } })
const tap = (data: string): Update => ({ callback_query: { id: 't', data, from: ali, message: { chat } } })

beforeEach(() => {
  calls.length = 0
  member = () => ({ status: 'member' })
  newCode.mockReset().mockResolvedValue({ status: 'sent', code: '012345' })
})

test('a stranger is first sent to the channel, and gets no code', async () => {
  member = () => ({ status: 'left' })
  await answerUpdate(write(`/start ${start}`), outside)
  expect(sent().map(({ text }) => text)).toEqual(['ru:join'])
  expect(buttons()).toEqual([
    { text: 'ru:joinButton', url: 'https://t.me/Salohiddinsvlog' },
    { text: 'ru:joinedButton', callback_data: `go:${start}` },
  ])
  // Telegram takes no more than this.
  expect(Buffer.byteLength(`go:${start}`)).toBeLessThanOrEqual(64)
  expect(newCode).not.toHaveBeenCalled()
})

test('saying "I joined" without joining changes nothing; after joining the code comes', async () => {
  member = () => ({ status: 'left' })
  await answerUpdate(tap(`go:${start}`), outside)
  expect(sent()).toEqual([])
  expect(calls.at(-1)).toEqual(['answerCallbackQuery', { callback_query_id: 't', text: 'ru:notJoined', show_alert: true }])

  member = () => ({ status: 'member' })
  await answerUpdate(tap(`go:${start}`), outside)
  expect(sent()[0].text).toContain('<code>012345</code>')
  expect(newCode).toHaveBeenCalledWith(start.slice(3), { id: '5', name: 'Ali Valiyev', username: 'ali' })
})

test.each([
  ['creator', undefined, true],
  ['administrator', undefined, true],
  ['restricted', true, true],
  ['restricted', false, false],
  ['kicked', undefined, false],
])('%s (%s) counts as following: %s', async (status, is_member, counts) => {
  member = () => ({ status, is_member })
  await answerUpdate(write(`/start ${start}`), outside)
  expect(newCode).toHaveBeenCalledTimes(counts ? 1 : 0)
})

test('somebody the channel never saw does not follow it; when Telegram cannot say, nobody is locked out', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  member = () => { throw new Error('getChatMember: Bad Request: user not found') }
  await answerUpdate(write(`/start ${start}`), outside)
  expect(newCode).not.toHaveBeenCalled()
  member = () => { throw new Error('getChatMember: Bad Request: member list is inaccessible') }
  await answerUpdate(write(`/start ${start}`), outside)
  expect(newCode).toHaveBeenCalledOnce()
  expect(quiet).toHaveBeenCalledOnce()
  quiet.mockRestore()
})

test('whoever comes without the site is sent there, in their own language', async () => {
  for (const text of ['/start', 'hello', '/start nonsense']) await answerUpdate(write(text), outside)
  expect(sent().map(({ text }) => text)).toEqual(['en:openSite', 'en:openSite', 'en:openSite'])
  expect(buttons()[0]).toEqual({ text: 'en:siteButton', url: 'https://example.test/en/sign-in' })
  expect(newCode).not.toHaveBeenCalled()
})

test('too many codes, and trouble with the database, are said out loud', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  newCode.mockResolvedValueOnce({ status: 'wait' }).mockResolvedValueOnce({ status: 'taken' }).mockRejectedValueOnce(new Error('down'))
  for (let n = 0; n < 3; n += 1) await answerUpdate(write(`/start ${start}`), outside)
  expect(sent().map(({ text }) => text)).toEqual(['ru:wait', 'ru:taken', 'ru:failed'])
  quiet.mockRestore()
})

test('groups and other bots get no answer', async () => {
  await answerUpdate(write(`/start ${start}`, { chat: { id: -1, type: 'group' } }), outside)
  await answerUpdate(write(`/start ${start}`, { from: { ...ali, is_bot: true } }), outside)
  await answerUpdate({}, outside)
  expect(calls).toEqual([])
})

test('the link carries the hash of what the browser keeps', () => {
  const secret = newSecret()
  expect(startOf('uz', requestOf(secret))).not.toContain(secret)
  expect(readStart(startOf('uz', requestOf(secret)))).toEqual({ locale: 'uz', request: requestOf(secret) })
  for (const bad of ['', 'uz_short', `de_${requestOf(secret)}`, `uz_${requestOf(secret)}x`]) expect(readStart(bad), bad).toBeNull()
})

test('the note to Supabase is signed with the key it can look up', () => {
  const token = idToken('key', 'https://example.test/api/telegram', { id: '5', name: 'Ali', username: null }, 1_800_000_000_000)
  const [head, body, signature] = token.split('.')
  const read = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString())
  const { kid, ...jwk } = publicKey('key')
  expect(read(head)).toEqual({ alg: 'EdDSA', typ: 'JWT', kid })
  expect(read(body)).toEqual({ iss: 'https://example.test/api/telegram', aud: 'treyner', sub: '5', iat: 1_800_000_000, exp: 1_800_000_120, name: 'Ali' })
  expect(verify(null, Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(signature, 'base64url'))).toBe(true)
  expect(jwk).not.toHaveProperty('d')
  expect(publicKey('other').kid).not.toBe(kid)
})

test('each use of the key has a value of its own', () => {
  const values = [webhookSecret('key'), databasePass('key'), codeHash('key', 'page', '000001'), codeHash('key', 'page', '000002'), codeHash('key', 'other', '000001')]
  expect(new Set(values).size).toBe(values.length)
})
