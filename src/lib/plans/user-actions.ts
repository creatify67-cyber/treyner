'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseAnswers, parseUserPlans } from './parse'

/**
 * Saves followed plans for the signed-in person. Returns the ids the account took, or null when
 * `owner` is not the one signed in.
 */
export async function uploadPlans(input: unknown, owner: unknown): Promise<{ stored: string[] } | null> {
  const plans = parseUserPlans(input)
  const user = await getCurrentUser()
  if (!user || user.id !== owner) return null
  if (!plans?.length) return { stored: [] }

  const supabase = await createServerSupabase()
  const results = await Promise.all(plans.map(async (plan) => ((await supabase.rpc('save_user_plan', { plan })).error ? null : plan.id)))
  return { stored: results.filter((id) => id !== null) }
}

/** Saves onboarding answers in the signed-in person's profile. */
export async function uploadAnswers(input: unknown, owner: unknown): Promise<{ stored: boolean } | null> {
  const answers = parseAnswers(input)
  const user = await getCurrentUser()
  if (!user || user.id !== owner) return null
  if (!answers) return { stored: false }
  const supabase = await createServerSupabase()
  const { error } = await supabase.rpc('save_answers', { answers })
  return { stored: !error }
}
