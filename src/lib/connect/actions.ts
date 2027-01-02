'use server'

import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'

/** A new read-only code for the signed-in person's training, or null when it could not be made. */
export async function createTrainingLink(): Promise<string | null> {
  if (!(await getCurrentUser())) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('create_training_link')
  return error ? null : (data as string)
}

/** Ends the signed-in person's code. */
export async function endTrainingLink(): Promise<boolean> {
  const user = await getCurrentUser()
  if (!user) return false
  const supabase = await createServerSupabase()
  return !(await supabase.from('training_links').delete().eq('user_id', user.id)).error
}
