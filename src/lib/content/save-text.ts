import 'server-only'
import { isId } from '@/lib/exercises/parse'
import { finish, isStaff, no } from '@/lib/exercises/staff-save'
import type { SaveResult } from '@/lib/exercises/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { parseTitleText } from '@/lib/workouts/parse'

/** What titled texts look like to the forms: the body is their description. */
export const bodyTextColumns = 'language, title, description:body, review_status, updated_at'

const kinds = {
  announcement: { table: 'announcement_translations', parent: 'announcement_id' },
  lesson: { table: 'lesson_translations', parent: 'lesson_id' },
} as const

/** Saves the title and body of an announcement or lesson in one language. */
export async function saveBodyText(
  kind: keyof typeof kinds,
  id: unknown,
  input: unknown,
  maxText: number,
  expectedUpdatedAt: string | null,
): Promise<SaveResult> {
  const text = parseTitleText(input, maxText)
  if (!isId(id) || !text || (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== 'string')) return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const { table: name, parent } = kinds[kind]
  const values = { title: text.title, body: text.description, review_status: text.reviewed ? 'reviewed' : 'draft' }
  const table = (await createServerSupabase()).from(name)
  const { data, error } = expectedUpdatedAt
    ? await table
        .update(values)
        .eq(parent, id)
        .eq('language', text.language)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at')
        .maybeSingle()
    : await table
        .insert({ ...values, [parent]: id, language: text.language })
        .select('updated_at')
        .maybeSingle()
  return finish(data, error)
}
