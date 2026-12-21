'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseBodyEntries } from './parse'

/**
 * Saves days of weight and measurements for the signed-in person. Returns the days the account took,
 * or null when `owner` is not the one signed in.
 */
export async function uploadBody(input: unknown, owner: unknown): Promise<{ stored: string[] } | null> {
  const entries = parseBodyEntries(input)
  const user = await getCurrentUser()
  if (!user || user.id !== owner) return null
  if (!entries?.length) return { stored: [] }

  const supabase = await createServerSupabase()
  const results = await Promise.all(
    entries.map(async (metric) => ((await supabase.rpc('save_body_metric', { metric })).error ? null : metric.date)),
  )
  return { stored: results.filter((date) => date !== null) }
}
