import type { ImportedExercise } from './types.ts'

export type SeedDb = {
  /** Adds the exercises that are not there yet and returns how many it added. */
  importBatch: (items: ImportedExercise[]) => Promise<number>
}

/** Safe to repeat: exercises already in the database are left exactly as they are. */
export async function seedExercises(db: SeedDb, items: ImportedExercise[], batchSize = 200) {
  let inserted = 0
  for (let start = 0; start < items.length; start += batchSize) {
    inserted += await db.importBatch(items.slice(start, start + batchSize))
  }
  return { inserted, skipped: items.length - inserted }
}
