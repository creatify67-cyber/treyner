import type { Locale } from '@/i18n/routing'
import type { Level, Muscle } from '@/lib/import/types'
import type { TranslationState, TranslationText } from './translation-status'

export type ContentStatus = 'draft' | 'published'
export type ExerciseSource = 'repdb' | 'free-exercise-db' | 'treyner'

/** Seconds spent moving into the effort, holding it and returning. */
export type Tempo = { down: number; hold: number; up: number }

export const categories = [
  'strength', 'cardio', 'plyometrics', 'stretching', 'olympic', 'powerlifting', 'strongman',
] as const

/** One line of the admin lists, from the exercise_overview view. */
export type ExerciseRow = {
  id: string
  slug: string
  status: ContentStatus
  level: Level | null
  equipment: string[]
  primary_muscles: Muscle[]
  art_source: ExerciseSource | null
  art_frames: string[]
  for_launch: boolean
} & Record<`name_${Locale}`, string | null> &
  Record<`state_${Locale}`, TranslationState>

export type ExerciseTranslation = TranslationText & {
  language: Locale
  instructions: string[]
  phase_labels: string[]
  updated_at: string
}

export type Exercise = {
  id: string
  slug: string
  source: ExerciseSource
  status: ContentStatus
  level: Level | null
  category: string | null
  equipment: string[]
  primary_muscles: Muscle[]
  secondary_muscles: Muscle[]
  met: number | null
  art_source: ExerciseSource | null
  art_frames: string[]
  tempo: Tempo
  for_launch: boolean
  updated_at: string
  translations: Partial<Record<Locale, ExerciseTranslation>>
}

export type ExerciseInput = {
  id: string
  level: Level
  category: string
  equipment: string[]
  primaryMuscles: Muscle[]
  secondaryMuscles: Muscle[]
  met: number | null
  artFrames: string[]
  tempo: Tempo
  forLaunch: boolean
}

export type TranslationInput = {
  exerciseId: string
  language: Locale
  name: string
  instructions: string[]
  cues: string[]
  commonMistake: string | null
  breathingCue: string | null
  phaseLabels: string[]
  /** Saving with true is the review. Saving with false makes it a draft. */
  reviewed: boolean
}

export type SaveProblem = 'conflict' | 'incomplete' | 'forbidden' | 'invalid' | 'taken'
export type SaveResult = { ok: true; updatedAt: string } | { ok: false; reason: SaveProblem }
