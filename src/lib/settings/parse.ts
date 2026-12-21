import { hasLocale } from 'next-intl'
import { routing } from '@/i18n/routing'
import { isRecord } from '@/lib/workouts/parse'
import { appTexts, MAX_TEXT, type AppText } from './texts'
import { defaultSettings, flagNames, type Flags, type GeneralSettings, type Settings } from './types'

const isRest = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 300
const isAppText = (key: string): key is AppText => appTexts.some((item) => item === key)
/** Braces and tags mean something in messages, so text with them would break the page. */
const isPlain = (text: string) => text.length <= MAX_TEXT && !/[{}<>]/.test(text)

/** Null when anything is wrong; empty texts are left out, which brings back the built-in one. */
export function parseTexts(value: unknown): Settings['texts'] | null {
  if (!isRecord(value)) return null
  const texts: Settings['texts'] = {}
  for (const [locale, list] of Object.entries(value)) {
    if (!hasLocale(routing.locales, locale) || !isRecord(list)) return null
    for (const [key, text] of Object.entries(list)) {
      if (!isAppText(key) || typeof text !== 'string' || !isPlain(text)) return null
      if (text.trim()) texts[locale] = { ...texts[locale], [key]: text.trim() }
    }
  }
  return texts
}

export function parseGeneral(value: unknown): GeneralSettings | null {
  if (!isRecord(value) || !isRest(value.defaultRestSeconds) || !isRecord(value.flags)) return null
  const { flags } = value
  if (!flagNames.every((name) => typeof flags[name] === 'boolean')) return null
  return {
    defaultRestSeconds: value.defaultRestSeconds,
    flags: Object.fromEntries(flagNames.map((name) => [name, flags[name]])) as Flags,
  }
}

/** The stored row over the defaults. Anything odd in it is passed over, so no page can break on it. */
export function readSettings(row: unknown): Settings {
  const { default_rest_seconds: rest, flags, texts } = isRecord(row) ? row : {}
  const stored = isRecord(flags) ? flags : {}
  const known = (list: unknown) =>
    Object.fromEntries(Object.entries(isRecord(list) ? list : {}).filter(([key, text]) => isAppText(key) && typeof text === 'string' && isPlain(text)))
  return {
    defaultRestSeconds: isRest(rest) ? rest : defaultSettings.defaultRestSeconds,
    flags: Object.fromEntries(
      flagNames.map((name) => [name, typeof stored[name] === 'boolean' ? stored[name] : defaultSettings.flags[name]]),
    ) as Flags,
    texts: isRecord(texts)
      ? Object.fromEntries(Object.entries(texts).flatMap(([locale, list]) => (hasLocale(routing.locales, locale) ? [[locale, known(list)]] : [])))
      : {},
  }
}
