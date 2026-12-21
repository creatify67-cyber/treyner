'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { isDay } from '@/lib/progress/days'
import { createServerSupabase } from '@/lib/supabase/server'

/** Notes that this person opened the app on this day of their phone. False to try again later. */
export async function noteVisit(day: unknown, owner: unknown): Promise<boolean> {
  if (!isDay(day)) return false
  const user = await getCurrentUser()
  if (!user || user.id !== owner) return false
  const supabase = await createServerSupabase()
  return !(await supabase.rpc('note_visit', { day })).error
}
