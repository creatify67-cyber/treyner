/** The fields we read from RepDB's free.json. */
export type RepDbExercise = {
  id: string
  name_en: string
  category: string
  force_type: string
  difficulty: string
  equipment?: string
  additional_required_equipment?: string[]
  primary_muscles?: string[]
  secondary_muscles?: string[]
  instructions_en?: string[]
  tips_en?: string[]
  images: { flat?: string[] }
  met?: number
}

/** The fields we read from free-exercise-db's exercises.json. */
export type FreeDbExercise = {
  id: string
  name: string
  level: string
  category: string
  force: string | null
  equipment: string | null
  primaryMuscles: string[]
  secondaryMuscles: string[]
  instructions: string[]
  images: string[]
}

export type ArtSource = 'repdb' | 'free-exercise-db'
export type Level = 'beginner' | 'intermediate' | 'advanced'

export type ImportedExercise = {
  slug: string
  source: ArtSource
  sourceId: string
  category: string
  level: Level
  equipment: string[]
  primaryMuscles: Muscle[]
  secondaryMuscles: Muscle[]
  met: number | null
  /** Held still, so one picture is enough. */
  isHold: boolean
  artSource: ArtSource | null
  artFrames: string[]
  status: 'draft'
  /** Part of the first public set. Set from data/launch-exercises.json. */
  forLaunch?: boolean
  en: { name: string; instructions: string[]; cues: string[] }
}

export const muscles = [
  'neck', 'traps', 'upper-back', 'lats', 'lower-back', 'chest', 'serratus',
  'front-delts', 'side-delts', 'rear-delts', 'rotator-cuff', 'biceps', 'triceps', 'forearms',
  'abs', 'obliques', 'hip-flexors', 'glutes', 'abductors', 'adductors',
  'quads', 'hamstrings', 'calves', 'shins',
] as const
export type Muscle = (typeof muscles)[number]
