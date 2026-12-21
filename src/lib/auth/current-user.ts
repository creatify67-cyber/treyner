import 'server-only'
import { cache } from 'react'
import { supabaseConfig } from '@/lib/supabase/config'
import { createServerSupabase } from '@/lib/supabase/server'

export type AppRole = 'user' | 'editor' | 'admin'
/** What staff still owe: nothing, the code of their authenticator, or adding one. */
export type CodeState = 'ok' | 'needed' | 'setup'
export type CurrentUser = {
  id: string
  email: string
  /** What the database lets them do now: staff who owe a code are ordinary users until they give it. */
  role: AppRole
  code: CodeState
}

type Access = { role: AppRole; disabled: boolean; code: CodeState }

/** The signed-in person's own access, or null when it could not be read. */
export async function readAccess(supabase: Awaited<ReturnType<typeof createServerSupabase>>) {
  const { data } = await supabase.rpc('my_access').maybeSingle<Access>()
  return data
}

/** The signed-in person, checked with Supabase, or null. A disabled account counts as signed out. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!supabaseConfig()) return null
  const supabase = await createServerSupabase()
  const { data } = await supabase.auth.getUser()
  if (!data.user) return null

  const { id, email = '' } = data.user
  const access = await readAccess(supabase)
  if (!access) return { id, email, role: 'user', code: 'ok' }
  if (access.disabled) return null
  return { id, email, role: access.code === 'ok' ? access.role : 'user', code: access.code }
})

/** Editors and admins, also before they give their code. */
export const isStaffAccount = (user: CurrentUser) => user.role !== 'user' || user.code !== 'ok'
