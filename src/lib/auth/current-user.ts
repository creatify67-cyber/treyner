import 'server-only'
import { cache } from 'react'
import { supabaseConfig } from '@/lib/supabase/config'
import { createServerSupabase } from '@/lib/supabase/server'

export type AppRole = 'user' | 'editor' | 'admin'
export type CurrentUser = { id: string; email: string; role: AppRole }

/** The signed-in person, checked with Supabase, or null. Disabled accounts count as plain users. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!supabaseConfig()) return null
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null

  const { id, email = '' } = data.user
  const [role, flags] = await Promise.all([
    supabase.from('user_roles').select('role').eq('user_id', id).maybeSingle(),
    supabase.from('account_flags').select('disabled').eq('user_id', id).maybeSingle(),
  ])
  if (!role.data || !flags.data || flags.data.disabled) return { id, email, role: 'user' }
  return { id, email, role: role.data.role as AppRole }
})
