// Takes the place of Telegram and Google in tests on this computer. Asks who is signing in instead of knowing.
// For Telegram it is the service our bot talks to: it knows who follows the channel and keeps what the bot sent.
// Only for the copy of Supabase here; see supabase/config.jsonc.
import { createServer } from 'node:http'

const pack = (person: object) => Buffer.from(JSON.stringify(person)).toString('base64url')
const unpack = (token: string) => JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as Record<string, string>
const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`)

const followers = new Set<string>()
const inbox = new Map<string, object[]>()
/** What the bot asks of Telegram: POST /bot<token>/<method>. */
function telegram(method: string, body: Record<string, unknown>): unknown {
  if (method === 'getChatMember') return { status: followers.has(String(body.user_id)) ? 'member' : 'left' }
  if (method === 'sendMessage') inbox.set(String(body.chat_id), [...(inbox.get(String(body.chat_id)) ?? []), body])
  if (method === 'answerCallbackQuery' && body.text) inbox.set(String(body.callback_query_id), [body])
  return true
}

createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url ?? '/', 'http://127.0.0.1:4455')
  const json = (data: object) => response.setHeader('content-type', 'application/json').end(JSON.stringify(data))
  const method = /^\/bot[^/]+\/(\w+)$/.exec(pathname)?.[1]

  if (method) {
    let body = ''
    request.on('data', (part) => (body += part))
    request.on('end', () => json({ ok: true, result: telegram(method, JSON.parse(body)) }))
  } else if (pathname === '/follow') {
    followers.add(searchParams.get('id') ?? '')
    json({})
  } else if (pathname === '/inbox') {
    json(inbox.get(searchParams.get('id') ?? '') ?? [])
  } else if (pathname === '/google/oauth/authorize') {
    const keep = ['redirect_uri', 'state'].map((name) => `<input type="hidden" name="${name}" value="${escape(searchParams.get(name) ?? '')}">`).join('')
    const field = (name: string) => `<label>${name} <input name="${name}"></label>`
    response.setHeader('content-type', 'text/html; charset=utf-8').end(
      `<!doctype html><title>Stand-in</title><h1>Stand-in for google</h1><form action="/answer">${keep}
       ${field('number')}${field('name')}${field('email')}
       <button name="answer" value="yes">Allow</button><button name="answer" value="no" formnovalidate>Cancel</button></form>`,
    )
  } else if (pathname === '/answer') {
    const back = new URL(searchParams.get('redirect_uri') ?? '')
    // Only ever back to this computer.
    if (back.hostname !== '127.0.0.1') return void response.writeHead(400).end()
    back.searchParams.set('state', searchParams.get('state') ?? '')
    if (searchParams.get('answer') === 'yes') {
      const [number, name, email] = ['number', 'name', 'email'].map((key) => searchParams.get(key) ?? '')
      back.searchParams.set('code', pack({ number, name, email }))
    } else back.searchParams.set('error', 'access_denied')
    response.writeHead(302, { location: back.href }).end()
  } else if (pathname === '/google/oauth/token') {
    let body = ''
    request.on('data', (part) => (body += part))
    request.on('end', () => json({ access_token: new URLSearchParams(body).get('code'), token_type: 'bearer', expires_in: 3600 }))
  } else {
    const token = /^Bearer (.+)$/.exec(request.headers.authorization ?? '')?.[1]
    if (!token) return void response.end('Stand-in for Telegram and Google')
    const { number, name, email } = unpack(token)
    if (pathname === '/google/api/v4/user') json({ id: Number(number), name, email, confirmed_at: '2026-01-01T00:00:00Z' })
    else if (pathname === '/google/api/v4/user/emails') json([])
    else response.writeHead(404).end()
  }
}).listen(4455, '127.0.0.1')
