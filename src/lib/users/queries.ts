import 'server-only'
import type { AppRole } from '@/lib/auth/current-user'
import { isId } from '@/lib/exercises/parse'
import { createServerSupabase } from '@/lib/supabase/server'
import type { UserDetails, UserRow } from './types'

/** Set in admin_users(). */
export const USERS_PAGE = 50

type Filters = { search?: string; role?: AppRole; disabled?: boolean; page: number }

export async function listUsers({ search, role, disabled, page }: Filters): Promise<{ rows: UserRow[]; total: number }> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('admin_users', {
    search: search?.slice(0, 200) ?? null,
    only_role: role ?? null,
    only_disabled: disabled ?? null,
    page,
  })
  if (error) throw new Error(`Could not load users: ${error.message}`)
  const rows = data as (UserRow & { total: number })[]
  return { rows, total: rows[0]?.total ?? 0 }
}

export async function getUserDetails(id: string): Promise<UserDetails | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('admin_user', { target: id })
  if (error) throw new Error(`Could not load the user: ${error.message}`)
  return data as UserDetails | null
}
