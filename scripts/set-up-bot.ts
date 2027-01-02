// Connects the Telegram bot to the live site: npm run bot:setup
// Asks for the bot's token without showing it and hands it to Vercel; it is not kept on this computer.
// On a Mac, npm run bot:setup -- --copied takes the token that was just copied, and empties the clipboard;
// npm run bot:setup -- --window asks in a window instead of the terminal.
// Run it again after @BotFather made a new token: it replaces the one on Vercel. The site has to be released after it.
import { createClient } from '@supabase/supabase-js'
import { execFileSync, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, chmodSync } from 'node:fs'
import { BOT, CHANNEL } from '../src/lib/telegram/config.ts'
import { databasePass, passHash, webhookSecret } from '../src/lib/telegram/keys.ts'

const SITE = 'https://treyner.vercel.app'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
if (!url || !secret) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are missing in .env.local')

/** Reads a line without showing it. */
async function askHidden(question: string): Promise<string> {
  const { stdin, stdout } = process
  if (!stdin.isTTY) throw new Error('Run this in a terminal, so that the token can be typed without being seen.')
  stdout.write(question)
  stdin.setRawMode(true)
  let typed = ''
  try {
    for await (const chunk of stdin) {
      const text = String(chunk)
      if (text.includes('\u0003')) throw new Error('Stopped. Nothing was changed.')
      // Some terminals wrap what is pasted in signs of their own.
      typed = (typed + text).replace(/\u001b\[20[01]~/g, '')
      if (/[\r\n]/.test(typed)) break
    }
  } finally {
    stdin.setRawMode(false)
    stdout.write('\n')
  }
  return typed.trim()
}

/** The same in a window of the Mac. */
function askInWindow(question: string): string {
  const { status, stdout } = spawnSync('osascript', [
    '-e', 'on run argv', '-e', 'activate',
    '-e', 'text returned of (display dialog (item 1 of argv) default answer "" with hidden answer with title "TREYNER" buttons {"Bekor qilish", "OK"} default button "OK" cancel button "Bekor qilish")',
    '-e', 'end run', question,
  ], { encoding: 'utf8' })
  if (status !== 0) throw new Error('The window was closed. Nothing was changed.')
  return stdout.trim()
}

const copied = process.argv.includes('--copied')
const looksRight = (text: string) => /^\d+:[\w-]{30,}$/.test(text)

/** Asks in the window until Telegram knows the token, and says each time what was wrong. */
async function askUntilRight(): Promise<string> {
  const question = `@${BOT} tokenini shu yerga qo\u02bbying (Command+V) va OK bosing. U nuqtalar bo\u02bblib ko\u02bbrinadi.`
  for (let trouble = ''; ; ) {
    const typed = askInWindow(trouble + question)
    if (!looksRight(typed)) {
      trouble = 'Bu token emas. Token raqamlar bilan boshlanadi va o\u02bbrtasida ikki nuqta bor.\n\n'
      continue
    }
    const answer = await fetch(`https://api.telegram.org/bot${typed}/getMe`).then((response) => response.status, () => 0)
    if (answer === 200) return typed
    trouble = answer === 401
      ? 'Telegram bu tokenni tanimadi: u eskirgan yoki to\u02bbliq emas. BotFather yuborgan ENG OXIRGI tokenni nusxalang.\n\n'
      : 'Telegram javob bermadi. Internetni tekshirib, qayta urining.\n\n'
  }
}

const token = process.argv.includes('--window')
  ? await askUntilRight()
  : copied
    ? execFileSync('pbpaste', { encoding: 'utf8' }).trim()
    : await askHidden(`Paste the token of @${BOT} from @BotFather and press Enter. It stays hidden.\n> `)
if (!looksRight(token)) {
  throw new Error(copied ? 'What you copied last is not the token of a bot. Copy the token in @BotFather, then run this again. Nothing was changed.' : 'That does not look like the token of a bot. Nothing was changed.')
}
if (copied) execFileSync('pbcopy', { input: '' })

async function telegram<T>(method: string, body: object = {}): Promise<T> {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null)
  const answer = (await response?.json().catch(() => null)) as { ok: boolean; result: T; description?: string } | null
  if (!answer?.ok) throw new Error(`Telegram refused ${method}: ${answer?.description ?? 'no answer'}`)
  return answer.result
}

const me = await telegram<{ id: number; username: string }>('getMe')
if (me.username !== BOT) throw new Error(`That is the token of @${me.username}, not of @${BOT}. Nothing was changed.`)
const place = await telegram<{ status: string }>('getChatMember', { chat_id: `@${CHANNEL}`, user_id: me.id })
if (place.status !== 'administrator') throw new Error(`@${BOT} is not an administrator of @${CHANNEL} yet, so it cannot see who follows it. Nothing was changed.`)
console.log(`The token is right, and the bot is an administrator of @${CHANNEL}.`)

// Made once and kept here, so that running this again does not change it.
let key = process.env.SIGN_IN_KEY
if (!key) {
  key = randomBytes(32).toString('base64url')
  appendFileSync('.env.local', `\n# Signs people in after the code from the Telegram bot. Made by npm run bot:setup; Vercel has the same.\nSIGN_IN_KEY=${key}\n`)
  chmodSync('.env.local', 0o600)
}

const { error } = await createClient(url, secret, { auth: { persistSession: false } }).rpc('set_telegram_pass', { hash: passHash(databasePass(key)) })
if (error) throw new Error(`The database did not take the pass: ${error.message}. Is supabase/migrations/0015_telegram_codes.sql there?`)
console.log('The database knows the site.')

for (const [name, value] of [['TELEGRAM_BOT_TOKEN', token], ['SIGN_IN_KEY', key]]) {
  // Over standard input, so the value is in no list of running programs. Whoever runs this and types the token
  // has said that an older one may go, which is what --confirm-name tells Vercel.
  const { status, stderr } = spawnSync('npx', ['vercel', 'env', 'add', name, '--environment', 'production', '--force', '--confirm-name', name, '--sensitive'], { input: value, encoding: 'utf8' })
  if (status !== 0) throw new Error(`Vercel did not take ${name}: ${stderr.replaceAll(value, '…').trim().split('\n').at(-1)}`)
}
console.log('Vercel has the two keys.')

await telegram('setWebhook', { url: `${SITE}/api/telegram`, secret_token: webhookSecret(key), allowed_updates: ['message', 'callback_query'], drop_pending_updates: true })
for (const [language_code, short_description] of [
  ['', 'TREYNER’ga kirish uchun kod yuboradi. treyner.vercel.app'],
  ['ru', 'Присылает код для входа в TREYNER. treyner.vercel.app'],
  ['en', 'Sends the code for signing in to TREYNER. treyner.vercel.app'],
]) await telegram('setMyShortDescription', { language_code, short_description })
console.log('DONE. Telegram brings messages to the site. Go back to the chat.')
