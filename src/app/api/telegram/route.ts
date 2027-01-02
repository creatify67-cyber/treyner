import { timingSafeEqual } from 'node:crypto'
import { getTranslations } from 'next-intl/server'
import { answerUpdate, type Update } from '@/lib/telegram/bot'
import { newCode } from '@/lib/telegram/codes'
import { telegramConfig } from '@/lib/telegram/config'
import { webhookSecret } from '@/lib/telegram/keys'

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** Telegram brings every message to the bot here. */
export async function POST(request: Request) {
  const config = telegramConfig()
  if (!config) return new Response(null, { status: 503 })
  const given = request.headers.get('x-telegram-bot-api-secret-token') ?? ''
  if (!/^[0-9a-f]+$/.test(given) || !same(given, webhookSecret(config.key))) return new Response(null, { status: 401 })

  const call = async (method: string, body: object) => {
    const response = await fetch(`${config.api}/bot${config.token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    })
    const answer = (await response.json()) as { ok: boolean; result?: unknown; description?: string }
    if (!answer.ok) throw new Error(`${method}: ${answer.description}`)
    return answer.result
  }

  try {
    await answerUpdate((await request.json()) as Update, {
      call,
      text: async (locale, key) => (await getTranslations({ locale, namespace: 'Bot' }))(key),
      newCode,
      site: new URL(config.issuer).origin,
    })
  } catch (error) {
    console.error('The bot could not answer.', error instanceof Error ? error.message : '')
  }
  // Anything else makes Telegram bring the same message again and again.
  return Response.json({})
}
