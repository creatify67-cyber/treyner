import type { Texts } from './types'

/**
 * The interface texts an admin can change, by their place in the message files. Only ones without
 * placeholders: a missing {count} would break the page that shows it.
 */
export const appTexts = [
  'App.description',
  'Home.noPlanTitle',
  'Home.noPlanText',
  'Home.doneToday',
  'Home.restTitle',
  'Home.promo',
  'Player.finished',
  'History.empty',
  'Progress.startStreak',
] as const
export type AppText = (typeof appTexts)[number]

export const MAX_TEXT = 300

type Messages = Record<string, object>

/** The messages with our own texts put in. */
export function withTexts<T extends Messages>(messages: T, texts: Texts | undefined): T {
  const changed: Messages = { ...messages }
  for (const [key, text] of Object.entries(texts ?? {})) {
    if (!text) continue
    const [section, name] = key.split('.')
    changed[section] = { ...changed[section], [name]: text }
  }
  return changed as T
}
