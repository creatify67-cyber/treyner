'use server'

import { saveBodyText } from '@/lib/content/save-text'
import { isId } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { finish, isStaff, no } from '@/lib/exercises/staff-save'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseAnnouncement } from './parse'
import { MAX_ANNOUNCEMENT } from './types'

export async function createAnnouncement(): Promise<{ ok: true; id: string } | { ok: false; reason: SaveProblem }> {
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('announcements').insert({ audience: 'everyone' }).select('id').single()
  if (error) return no(saveProblem(error))
  return { ok: true, id: data.id }
}

export async function saveAnnouncement(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const announcement = parseAnnouncement(input)
  if (!announcement || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const { id, ...values } = announcement
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('announcements')
    .update(values)
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

export async function saveAnnouncementText(id: string, input: unknown, expectedUpdatedAt: string | null): Promise<SaveResult> {
  return saveBodyText('announcement', id, input, MAX_ANNOUNCEMENT, expectedUpdatedAt)
}

export async function setAnnouncementPublished(id: string, published: boolean): Promise<SaveResult> {
  if (!isId(id) || typeof published !== 'boolean') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('announcements')
    .update({ status: published ? 'published' : 'draft' })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}
