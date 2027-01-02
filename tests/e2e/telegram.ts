import { expect, type Page } from '@playwright/test'
import { webhookSecret } from '../../src/lib/telegram/keys'

// Somebody's Telegram app, as far as our bot can tell. Messages go to the site the way Telegram brings them.
const TELEGRAM = 'http://127.0.0.1:4455'
export type TelegramUser = { number: string; name: string }
type Button = { text: string; url?: string; callback_data?: string }
type Message = { text: string; reply_markup: { inline_keyboard: Button[][] } }

const from = (who: TelegramUser) => ({ id: Number(who.number), is_bot: false, first_name: who.name, language_code: 'en' })
const chat = (who: TelegramUser) => ({ id: Number(who.number), type: 'private' })
const bring = async (page: Page, update: object, secret = webhookSecret(process.env.SIGN_IN_KEY ?? '')) =>
  page.request.post('/api/telegram', { data: update, headers: { 'x-telegram-bot-api-secret-token': secret } })

export const write = (page: Page, who: TelegramUser, text: string, secret?: string) => bring(page, { message: { text, from: from(who), chat: chat(who) } }, secret)
export const tap = (page: Page, who: TelegramUser, data: string, id: string = crypto.randomUUID()) =>
  bring(page, { callback_query: { id, data, from: from(who), message: { chat: chat(who) } } })
export const follow = (page: Page, who: TelegramUser) => page.request.get(`${TELEGRAM}/follow?id=${who.number}`)

/** Everything the bot has written to somebody, or the small window after a tap. */
export const inbox = async (page: Page, id: string): Promise<Message[]> => (await page.request.get(`${TELEGRAM}/inbox?id=${id}`)).json()
export const buttonsOf = (message: Message) => message.reply_markup.inline_keyboard.flat()
export const codeIn = (message: Message) => /<code>(\d{6})<\/code>/.exec(message.text)?.[1]

/** What the link on the page makes Telegram send to the bot. */
export async function startFrom(page: Page) {
  await expect(page).toHaveURL(/\/sign-in\/telegram/)
  const link = new URL((await page.locator('a[href^="https://t.me/"]').getAttribute('href'))!)
  return `/start ${link.searchParams.get('start')}`
}

export async function giveCode(page: Page, code: string) {
  // The page before stays in the document for a while, hidden.
  const form = page.locator('form').filter({ has: page.locator('input[name=code]') }).filter({ visible: true })
  await form.locator('input[name=code]').fill(code)
  await form.locator('button[type=submit]').click()
}

/** Somebody who follows the channel already: the bot, its code, and back on the page. */
export async function useBot(page: Page, who: TelegramUser) {
  await follow(page, who)
  await write(page, who, await startFrom(page))
  const code = codeIn((await inbox(page, who.number)).at(-1)!)
  await giveCode(page, code!)
}
