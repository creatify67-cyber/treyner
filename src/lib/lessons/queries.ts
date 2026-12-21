import 'server-only'
import { cache } from 'react'
import type { Locale } from '@/i18n/routing'
import { visitorSupabase } from '@/lib/content/client'
import { bodyTextColumns } from '@/lib/content/save-text'
import { isId } from '@/lib/exercises/parse'
import { createServerSupabase } from '@/lib/supabase/server'
import { exerciseColumns, pickName, toChoice } from '@/lib/workouts/queries'
import type { WorkoutText } from '@/lib/workouts/types'
import type { AdminLesson, LessonRow, PublicLesson } from './types'

export async function listAdminLessons(locale: Locale): Promise<LessonRow[]> {
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('lessons')
    .select('id, slug, position, status, lesson_translations (language, title)')
    .is('deleted_at', null)
    .order('position')
    .order('slug')
    .overrideTypes<(Omit<LessonRow, 'title'> & { lesson_translations: { language: Locale; title: string }[] })[], { merge: false }>()
  if (error) throw new Error(`Could not load lessons: ${error.message}`)
  return data.map(({ lesson_translations, ...row }) => ({
    ...row,
    title: pickName(lesson_translations.map(({ language, title }) => ({ language, name: title })), locale, '') || null,
  }))
}

type StoredLesson = Omit<AdminLesson, 'exercise' | 'translations'> & {
  exercises: Parameters<typeof toChoice>[0] | null
  lesson_translations: WorkoutText[]
}

export async function getLesson(id: string, locale: Locale): Promise<AdminLesson | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('lessons')
    .select(
      `id, slug, position, main_muscles, helper_muscles, status, updated_at,
       exercises (${exerciseColumns}), lesson_translations (${bodyTextColumns})`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
    .overrideTypes<StoredLesson, { merge: false }>()
  if (error) throw new Error(`Could not load the lesson: ${error.message}`)
  if (!data) return null
  const { exercises, lesson_translations, ...lesson } = data
  return {
    ...lesson,
    exercise: exercises && toChoice(exercises, locale),
    translations: Object.fromEntries(lesson_translations.map((text) => [text.language, text])),
  }
}

type StoredPublic = Omit<PublicLesson, 'texts'> & { lesson_translations: { language: Locale; title: string; body: string }[] }

/** Every published lesson, in the order editors gave them. */
export const listPublicLessons = cache(async (): Promise<PublicLesson[]> => {
  const db = await visitorSupabase()
  if (!db) return []
  const { data, error } = await db
    .from('lessons')
    .select('id, slug, exercise_id, main_muscles, helper_muscles, lesson_translations (language, title, body)')
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('position')
    .order('slug')
    .overrideTypes<StoredPublic[], { merge: false }>()
  if (error) throw new Error(`Could not load lessons: ${error.message}`)
  return data.map(({ lesson_translations, ...lesson }) => ({
    ...lesson,
    texts: Object.fromEntries(lesson_translations.map(({ language, ...text }) => [language, text])),
  }))
})
