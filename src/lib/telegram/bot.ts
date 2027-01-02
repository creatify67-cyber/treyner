import type { Locale } from '@/i18n/routing'
import { CHANNEL } from './config'
import type { TelegramPerson } from './keys'
import { readStart, startOf } from './request'

type Sender = { id: number; is_bot?: boolean; first_name?: string; last_name?: string; username?: string; language_code?: string }
/** The parts of a message from Telegram that matter here. */
export type Update = {
  message?: { text?: string; from?: Sender; chat: { id: number; type: string } }
  callback_query?: { id: string; data?: string; from: Sender; message?: { chat: { id: number; type: string } } }
}

export type BotText =
  | 'join' | 'joinButton' | 'joinedButton' | 'notJoined' | 'code' | 'codeNote' | 'copyButton' | 'newCodeButton' | 'wait' | 'taken' | 'openSite' | 'siteButton' | 'failed'

export type Outside = {
  /** Asks Telegram to do something. Throws when it refuses, with its own words. */
  call: (method: string, body: object) => Promise<unknown>
  text: (locale: Locale, key: BotText) => Promise<string>
  /** Makes a code for the page that asked, and keeps it. */
  newCode: (request: string, person: TelegramPerson) => Promise<{ status: 'sent'; code: string } | { status: 'wait' | 'taken' }>
  site: string
}

const AGAIN = 'go:'

const languageOf = ({ language_code: code = '' }: Sender): Locale => (code.startsWith('ru') ? 'ru' : code.startsWith('en') ? 'en' : 'uz')

/** Whether somebody follows the channel; null when Telegram does not say. */
async function follows(userId: number, call: Outside['call']): Promise<boolean | null> {
  try {
    const member = (await call('getChatMember', { chat_id: `@${CHANNEL}`, user_id: userId })) as { status: string; is_member?: boolean }
    return ['creator', 'administrator', 'member'].includes(member.status) || (member.status === 'restricted' && member.is_member === true)
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    // That is how it answers about somebody the channel has never seen.
    if (/user not found|PARTICIPANT_ID_INVALID/i.test(reason)) return false
    console.error('Telegram did not say who follows the channel. Is the bot still an administrator there?', reason)
    return null
  }
}

/** Answers one message or one tap. First the channel, then the code. */
export async function answerUpdate(update: Update, { call, text, newCode, site }: Outside) {
  const tap = update.callback_query
  const from = tap?.from ?? update.message?.from
  const chat = tap?.message?.chat ?? update.message?.chat
  // Codes are for one person, so the bot keeps quiet in groups.
  if (!from || from.is_bot || chat?.type !== 'private') return

  const words = tap ? (tap.data?.startsWith(AGAIN) ? tap.data.slice(AGAIN.length) : '') : (/^\/start(?:@\w+)?(?:\s+(\S+))?/.exec(update.message?.text ?? '')?.[1] ?? '')
  const asked = readStart(words)
  const locale = asked?.locale ?? languageOf(from)
  const say = (key: BotText) => text(locale, key)
  const again = AGAIN + (asked ? startOf(asked.locale, asked.request) : '')
  const send = (message: string, buttons: object[][] = []) =>
    call('sendMessage', { chat_id: chat.id, text: message, parse_mode: 'HTML', reply_markup: { inline_keyboard: buttons } })
  // Until this is answered, the button keeps turning. A tap too old to be answered still gets its message.
  const answerTap = async (message?: string) => {
    if (tap) await call('answerCallbackQuery', { callback_query_id: tap.id, ...(message && { text: message, show_alert: true }) }).catch(() => {})
  }

  // Nobody is locked out because Telegram could not tell.
  if ((await follows(from.id, call)) === false) {
    if (tap) return void (await answerTap(await say('notJoined')))
    return void (await send(await say('join'), [
      [{ text: await say('joinButton'), url: `https://t.me/${CHANNEL}` }],
      [{ text: await say('joinedButton'), callback_data: again }],
    ]))
  }
  await answerTap()

  // Somebody who found the bot without coming from the site.
  if (!asked) return void (await send(await say('openSite'), [[{ text: await say('siteButton'), url: `${site}${locale === 'uz' ? '' : `/${locale}`}/sign-in` }]]))

  const name = [from.first_name, from.last_name].filter(Boolean).join(' ').trim() || from.username || 'Telegram'
  const made = await newCode(asked.request, { id: String(from.id), name, username: from.username ?? null }).catch((error: unknown) => {
    console.error('No Telegram code could be made.', error instanceof Error ? error.message : '')
    return { status: 'failed' as const }
  })
  if (made.status !== 'sent') {
    return void (await send(await say(made.status), made.status === 'failed' ? [[{ text: await say('newCodeButton'), callback_data: again }]] : []))
  }
  await send(`${await say('code')}\n\n<code>${made.code}</code>\n\n${await say('codeNote')}`, [
    [{ text: await say('copyButton'), copy_text: { text: made.code } }],
    [{ text: await say('newCodeButton'), callback_data: again }],
  ])
}
