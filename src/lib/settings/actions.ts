'use server'

import { updateTag } from 'next/cache'
import { finish, isAdmin, no } from '@/lib/exercises/staff-save'
import type { SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseGeneral, parseTexts } from './parse'
import { SETTINGS_TAG } from './queries'

async function save(values: object, expectedUpdatedAt: string): Promise<SaveResult> {
  if (typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isAdmin())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('app_settings')
    .update(values)
    .eq('id', 'app')
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  if (data) updateTag(SETTINGS_TAG)
  return finish(data, error)
}

export async function saveGeneral(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const general = parseGeneral(input)
  if (!general) return no('invalid')
  return save({ default_rest_seconds: general.defaultRestSeconds, flags: general.flags }, expectedUpdatedAt)
}

export async function saveTexts(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const texts = parseTexts(input)
  return texts ? save({ texts }, expectedUpdatedAt) : no('invalid')
}

/** The database allows switching it on only to an admin who gave a code. */
export async function setStaffCodeRequired(required: boolean): Promise<SaveResult> {
  if (typeof required !== 'boolean') return no('invalid')
  if (!(await isAdmin())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('set_staff_code_required', { required })
  return finish(typeof data === 'string' ? { updated_at: data } : null, error)
}
