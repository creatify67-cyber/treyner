import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { cacheLife, cacheTag } from 'next/cache'
import { createServerSupabase } from '@/lib/supabase/server'
import { supabaseConfig } from '@/lib/supabase/config'
import { readSettings } from './parse'
import { defaultSettings, type Settings } from './types'

export const SETTINGS_TAG = 'settings'
const columns = 'default_rest_seconds, flags, texts, updated_at'

/**
 * The settings for every page. Kept for minutes, because each page's texts depend on them; saving
 * refreshes them at once. Never fails: without the database the app has its built-in settings.
 */
export async function getSettings(): Promise<Settings> {
  'use cache'
  cacheLife('minutes')
  cacheTag(SETTINGS_TAG)
  const config = supabaseConfig()
  if (!config) return defaultSettings
  const db = createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const { data, error } = await db.from('app_settings').select(columns).maybeSingle()
    if (!error) return readSettings(data)
  }
  return defaultSettings
}

/** What is stored right now, for the page that changes it. */
export async function getSettingsForAdmin(): Promise<{ settings: Settings; staffCodeRequired: boolean; version: string }> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('app_settings').select(`${columns}, staff_code_required`).single()
  if (error) throw new Error(`Could not load the settings: ${error.message}`)
  return { settings: readSettings(data), staffCodeRequired: data.staff_code_required, version: data.updated_at }
}
