'use server'

import { refresh } from 'next/cache'
import { isId } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { isAdmin, no } from '@/lib/exercises/staff-save'
import type { SaveProblem } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { roles } from './types'

type Changed = { ok: true } | { ok: false; reason: SaveProblem }

/** `expected` is the role the page showed, so a change made meanwhile is not overwritten. */
export async function setRole(id: string, role: string, expected: string): Promise<Changed> {
  if (!isId(id) || !roles.some((item) => item === role) || !roles.some((item) => item === expected)) return no('invalid')
  if (!(await isAdmin())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('user_roles').update({ role }).eq('user_id', id).eq('role', expected).select('role').maybeSingle()
  return changed(data, error)
}

export async function setDisabled(id: string, disabled: boolean): Promise<Changed> {
  if (!isId(id) || typeof disabled !== 'boolean') return no('invalid')
  if (!(await isAdmin())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('account_flags').update({ disabled }).eq('user_id', id).select('disabled').maybeSingle()
  return changed(data, error)
}

function changed(data: unknown, error: { code?: string; message: string } | null): Changed {
  if (error) return no(saveProblem(error))
  if (!data) return no('conflict')
  refresh()
  return { ok: true }
}
