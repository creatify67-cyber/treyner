import 'server-only'
import type { Locale } from '@/i18n/routing'
import { muscles, type Muscle } from '@/lib/import/types'
import { createServerSupabase } from '@/lib/supabase/server'
import { isId } from './parse'
import { searchKey } from './search'
import type { TranslationState } from './translation-status'
import type { ContentStatus, Exercise, ExerciseRow, ExerciseTranslation } from './types'

export const PAGE_SIZE = 50

const rowColumns =
  'id, slug, status, level, equipment, primary_muscles, art_source, art_frames, for_launch, ' +
  'name_uz, name_ru, name_en, state_uz, state_ru, state_en'

export type ExerciseFilters = {
  q?: string
  status?: ContentStatus
  equipment?: string
  muscle?: string
  launchOnly?: boolean
  /** Only exercises whose text in this language is in one of these states. */
  text?: { language: Locale; states: TranslationState[] }
  page: number
}

export async function listExercises(filters: ExerciseFilters): Promise<{ rows: ExerciseRow[]; total: number }> {
  const supabase = await createServerSupabase()
  let query = supabase.from('exercise_overview').select(rowColumns, { count: 'exact' })

  const key = searchKey(filters.q ?? '')
  if (key) query = query.ilike('search', `%${key}%`)
  if (filters.status) query = query.eq('status', filters.status)
  if (filters.equipment === 'none') query = query.eq('equipment', '{}')
  else if (filters.equipment) query = query.contains('equipment', [filters.equipment])
  if (muscles.includes(filters.muscle as Muscle)) {
    query = query.or(`primary_muscles.cs.{${filters.muscle}},secondary_muscles.cs.{${filters.muscle}}`)
  }
  if (filters.launchOnly) query = query.is('for_launch', true)
  if (filters.text) query = query.in(`state_${filters.text.language}`, filters.text.states)

  const start = (filters.page - 1) * PAGE_SIZE
  const { data, error, count } = await query
    .order('for_launch', { ascending: false })
    .order('slug')
    .range(start, start + PAGE_SIZE - 1)
    .overrideTypes<ExerciseRow[], { merge: false }>()

  // Asking for a page past the end is an empty page, not a failure.
  if (error?.code === 'PGRST103') return { rows: [], total: count ?? 0 }
  if (error) throw new Error(`Could not load exercises: ${error.message}`)
  return { rows: data, total: count ?? 0 }
}

/** How many launch exercises are reviewed in one language. */
export async function launchProgress(language: Locale): Promise<{ reviewed: number; total: number }> {
  const supabase = await createServerSupabase()
  const launch = () =>
    supabase.from('exercise_overview').select('id', { count: 'exact', head: true }).is('for_launch', true)
  const [reviewed, total] = await Promise.all([launch().eq(`state_${language}`, 'reviewed'), launch()])
  const error = reviewed.error ?? total.error
  if (error) throw new Error(`Could not load progress: ${error.message}`)
  return { reviewed: reviewed.count ?? 0, total: total.count ?? 0 }
}

type Stored = Omit<Exercise, 'translations'> & { exercise_translations: ExerciseTranslation[] }

export async function getExercise(id: string): Promise<Exercise | null> {
  if (!isId(id)) return null
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('exercises')
    .select(
      `id, slug, source, status, level, category, equipment, primary_muscles, secondary_muscles, met,
       art_source, art_frames, tempo, for_launch, updated_at,
       exercise_translations (language, name, instructions, cues, common_mistake, breathing_cue,
         phase_labels, review_status, updated_at)`,
    )
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle()
    .overrideTypes<Stored, { merge: false }>()
  if (error) throw new Error(`Could not load the exercise: ${error.message}`)
  if (!data) return null

  const { exercise_translations, ...exercise } = data
  return { ...exercise, translations: Object.fromEntries(exercise_translations.map((text) => [text.language, text])) }
}
