import { createHash, randomBytes } from 'node:crypto'
import { routing, type Locale } from '@/i18n/routing'

// The page that asks for a code keeps a secret in a cookie. The link to the bot carries only its hash, so the
// code works in the browser that asked, and a link somebody sees or passes on is no help to them.

export const REQUEST_COOKIE = 'telegram-sign-in'
export const REQUEST_SECONDS = 30 * 60

export const newSecret = () => randomBytes(32).toString('base64url')
export const requestOf = (secret: string) => createHash('sha256').update(secret).digest('base64url')

/** What the link hands to the bot: the language of the page, and which page it was. Telegram takes 64 signs. */
export const startOf = (locale: Locale, request: string) => `${locale}_${request}`

export function readStart(text: string): { locale: Locale; request: string } | null {
  const [, language, request] = /^([a-z]{2})_([\w-]{43})$/.exec(text) ?? []
  const locale = routing.locales.find((known) => known === language)
  return locale && request ? { locale, request } : null
}
