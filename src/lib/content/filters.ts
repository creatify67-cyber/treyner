import { commonEquipment } from '@/components/admin/equipment'
import type { Locale } from '@/i18n/routing'
import { searchKey } from '@/lib/exercises/search'
import { muscles, type Level, type Muscle } from '@/lib/import/types'
import { oneOf } from '@/lib/search-params'
import { bodyAreas, goals, type BodyArea, type Goal } from '@/lib/workouts/types'
import type { PublicExercise, PublicWorkout } from './types'

export const durationBands = ['short', 'medium', 'long'] as const
export type DurationBand = (typeof durationBands)[number]
const levels = ['beginner', 'intermediate', 'advanced'] as const satisfies Level[]

export const durationBand = (seconds: number): DurationBand =>
  seconds <= 600 ? 'short' : seconds <= 1200 ? 'medium' : 'long'

/** The text in this language, else English, else whatever there is. */
export function pickText<T>(texts: Partial<Record<Locale, T>>, locale: Locale): T | undefined {
  return texts[locale] ?? texts.en ?? Object.values(texts)[0]
}

type Params = Record<string, string | undefined>
const query = (value: string | undefined) => (value ?? '').trim().slice(0, 100)
const equipmentParam = (value: string | undefined) =>
  value === 'none' ? 'none' : oneOf(commonEquipment, value)

/** Drops what is not set, so filters compare cleanly. */
const defined = <T extends object>(value: T) =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T

export type LibraryFilters = {
  q: string
  area?: BodyArea
  level?: Level
  length?: DurationBand
  goal?: Goal
  /** 'none' for workouts that need nothing. */
  equipment?: string
}

export const libraryFilters = (params: Params): LibraryFilters =>
  defined({
    q: query(params.q),
    area: oneOf(bodyAreas, params.area),
    level: oneOf(levels, params.level),
    length: oneOf(durationBands, params.length),
    goal: oneOf(goals, params.goal),
    equipment: equipmentParam(params.equipment),
  })

const matchesEquipment = (have: string[], wanted?: string) =>
  !wanted || (wanted === 'none' ? have.length === 0 : have.includes(wanted))
const matchesSearch = (search: string, q: string) => !searchKey(q) || search.includes(searchKey(q))

export function filterWorkouts(list: PublicWorkout[], filters: LibraryFilters): PublicWorkout[] {
  return list.filter(
    (workout) =>
      matchesSearch(workout.search, filters.q) &&
      (!filters.area || workout.body_area === filters.area) &&
      (!filters.level || workout.level === filters.level) &&
      (!filters.length || durationBand(workout.duration_seconds) === filters.length) &&
      (!filters.goal || workout.goal === filters.goal) &&
      matchesEquipment(workout.equipment, filters.equipment),
  )
}

export type ExerciseFilters = { q: string; muscle?: Muscle; equipment?: string }

export const exerciseFilters = (params: Params): ExerciseFilters =>
  defined({ q: query(params.q), muscle: oneOf(muscles, params.muscle), equipment: equipmentParam(params.equipment) })

export function filterExercises(list: PublicExercise[], filters: ExerciseFilters): PublicExercise[] {
  const { muscle } = filters
  return list.filter(
    (exercise) =>
      matchesSearch(exercise.search, filters.q) &&
      (!muscle || exercise.primary_muscles.includes(muscle) || exercise.secondary_muscles.includes(muscle)) &&
      matchesEquipment(exercise.equipment, filters.equipment),
  )
}

export const workoutsForMuscle = (list: PublicWorkout[], muscle: Muscle) =>
  list.filter((workout) => workout.primary_muscles.includes(muscle))
