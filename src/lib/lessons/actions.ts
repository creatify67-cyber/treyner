'use server'

import { saveBodyText } from '@/lib/content/save-text'
import { isId } from '@/lib/exercises/parse'
import { saveProblem } from '@/lib/exercises/save-problem'
import { finish, isStaff, no } from '@/lib/exercises/staff-save'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseLesson, parseNewLesson } from './parse'
import { MAX_LESSON } from './types'

export async function createLesson(input: unknown): Promise<{ ok: true; id: string } | { ok: false; reason: SaveProblem }> {
  const lesson = parseNewLesson(input)
  if (!lesson) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.from('lessons').insert(lesson).select('id').single()
  if (error) return no(saveProblem(error))
  return { ok: true, id: data.id }
}

export async function saveLesson(input: unknown, expectedUpdatedAt: string): Promise<SaveResult> {
  const lesson = parseLesson(input)
  if (!lesson || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const { id, ...values } = lesson
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('lessons')
    .update(values)
    .eq('id', id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

export async function saveLessonText(id: string, input: unknown, expectedUpdatedAt: string | null): Promise<SaveResult> {
  return saveBodyText('lesson', id, input, MAX_LESSON, expectedUpdatedAt)
}

export async function setLessonPublished(id: string, published: boolean): Promise<SaveResult> {
  if (!isId(id) || typeof published !== 'boolean') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('lessons')
    .update({ status: published ? 'published' : 'draft' })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}
