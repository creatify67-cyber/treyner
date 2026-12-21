import { createClient } from '@supabase/supabase-js'
import { readSettings } from './parse'
import { defaultSettings, type Settings } from './types'

const ATTEMPTS = 2

/**
 * The stored settings, or the built-in ones when they cannot be had soon. Every page depends on
 * this, so a slow database must not hold it up: each attempt ends after `waitMs`.
 */
export async function fetchSettings(config: { url: string; key: string } | null, fetcher: typeof fetch = fetch, waitMs = 2000): Promise<Settings> {
  if (!config) return defaultSettings
  const db = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetcher(input, { ...init, signal: AbortSignal.timeout(waitMs) }) },
    // Ours decides how often to ask.
    db: { retry: false },
  })
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const { data, error } = await db.from('app_settings').select('default_rest_seconds, flags, texts').limit(1)
    if (!error) return readSettings(data[0])
  }
  return defaultSettings
}
