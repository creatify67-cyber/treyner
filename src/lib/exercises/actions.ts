'use server'

import { refresh } from 'next/cache'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createServerSupabase } from '@/lib/supabase/server'
import { isId, parseExercise, parseTranslation } from './parse'
import { saveProblem } from './save-problem'
import type { ExerciseInput, SaveProblem, SaveResult, TranslationInput } from './types'

const no = (reason: SaveProblem): SaveResult => ({ ok: false, reason })

async function isStaff() {
  const user = await getCurrentUser()
  return user?.role === 'editor' || user?.role === 'admin'
}

function finish(
  data: { updated_at: string } | null,
  error: { code?: string; message: string } | null,
): SaveResult {
  if (error) return no(saveProblem(error))
  // No row matched: someone saved a newer version first.
  if (!data) return no('conflict')
  refresh()
  return { ok: true, updatedAt: data.updated_at }
}

export async function saveExercise(input: ExerciseInput, expectedUpdatedAt: string): Promise<SaveResult> {
  const exercise = parseExercise(input)
  if (!exercise || typeof expectedUpdatedAt !== 'string') return no('invalid')
  if (!(await isStaff())) return no('forbidden')

  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('exercises')
    .update({
      level: exercise.level,
      category: exercise.category,
      equipment: exercise.equipment,
      primary_muscles: exercise.primaryMuscles,
      secondary_muscles: exercise.secondaryMuscles,
      met: exercise.met,
      art_frames: exercise.artFrames,
      tempo: exercise.tempo,
      for_launch: exercise.forLaunch,
    })
    .eq('id', exercise.id)
    .eq('updated_at', expectedUpdatedAt)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}

export async function saveTranslation(
  input: TranslationInput,
  expectedUpdatedAt: string | null,
): Promise<SaveResult> {
  const text = parseTranslation(input)
  if (!text || (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== 'string')) return no('invalid')
  if (!(await isStaff())) return no('forbidden')

  const values = {
    name: text.name,
    instructions: text.instructions,
    cues: text.cues,
    common_mistake: text.commonMistake,
    breathing_cue: text.breathingCue,
    phase_labels: text.phaseLabels,
    review_status: text.reviewed ? 'reviewed' : 'draft',
  }
  const table = (await createServerSupabase()).from('exercise_translations')
  const { data, error } = expectedUpdatedAt
    ? await table
        .update(values)
        .eq('exercise_id', text.exerciseId)
        .eq('language', text.language)
        .eq('updated_at', expectedUpdatedAt)
        .select('updated_at')
        .maybeSingle()
    : await table
        .insert({ ...values, exercise_id: text.exerciseId, language: text.language })
        .select('updated_at')
        .maybeSingle()
  return finish(data, error)
}

export async function setPublished(id: string, published: boolean): Promise<SaveResult> {
  if (!isId(id) || typeof published !== 'boolean') return no('invalid')
  if (!(await isStaff())) return no('forbidden')
  const supabase = await createServerSupabase()
  const { data, error } = await supabase
    .from('exercises')
    .update({ status: published ? 'published' : 'draft' })
    .eq('id', id)
    .select('updated_at')
    .maybeSingle()
  return finish(data, error)
}
