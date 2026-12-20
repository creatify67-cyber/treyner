import type { ExerciseSource } from './types'

// The version data/free-exercise-db.json came from.
const photos = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/a304abf2afcf2d2e89db658431f2a1ae52b5ebf1/exercises'

/** The address of one picture. Draft-only photos stay on GitHub; everything else is in our bucket. */
export const artUrl = (supabaseUrl: string, source: ExerciseSource, path: string) =>
  source === 'free-exercise-db'
    ? `${photos}/${path}`
    : `${supabaseUrl}/storage/v1/object/public/exercise-art/${path}`
