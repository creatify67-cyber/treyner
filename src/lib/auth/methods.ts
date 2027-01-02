import type { Provider } from '@supabase/supabase-js'

/** The ways to sign in without a password, in the order they are offered. Each can be switched off in the settings. */
export const methods = ['telegram', 'google'] as const
export type Method = (typeof methods)[number]
/** Every way in, also the one that is kept for people who already use it. */
export type Way = Method | 'email'

/**
 * What Supabase calls each of them. Tests on this computer put stand-ins there, because nobody can
 * sign in to the real ones by machine.
 */
export const providers = {
  telegram: process.env.TELEGRAM_PROVIDER ?? 'custom:telegram-bot',
  google: process.env.GOOGLE_PROVIDER ?? 'google',
} as Record<Method, Provider>

export const isMethod = (value: unknown): value is Method => methods.some((method) => method === value)

/** Supabase's name back into ours; null for one this app does not offer. */
export const wayOf = (provider: string): Way | null =>
  provider === 'email' ? 'email' : (methods.find((method) => providers[method] === provider) ?? null)
