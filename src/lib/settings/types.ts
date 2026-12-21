import type { Locale } from '@/i18n/routing'
import type { AppText } from './texts'

/** Parts of the app an admin can switch off and on. */
export const flagNames = ['lessons', 'challenges'] as const
export type Flag = (typeof flagNames)[number]
export type Flags = Record<Flag, boolean>
export type Texts = Partial<Record<AppText, string>>

export type GeneralSettings = { defaultRestSeconds: number; flags: Flags }
export type Settings = GeneralSettings & { texts: Partial<Record<Locale, Texts>> }

/** Lessons wait until the first one is published. */
export const defaultSettings: Settings = {
  defaultRestSeconds: 30,
  flags: { lessons: false, challenges: true },
  texts: {},
}
