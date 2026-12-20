import { normalizeName, toCategory, toEquipment, toLevel, toMuscles, toSlug } from './normalize.ts'
import type { FreeDbExercise, ImportedExercise, RepDbExercise } from './types.ts'

function fromRepDb(exercise: RepDbExercise, twin?: FreeDbExercise): ImportedExercise {
  const frames = exercise.images.flat ?? []
  const primary = toMuscles(exercise.primary_muscles ?? twin?.primaryMuscles)
  const secondary = toMuscles(exercise.secondary_muscles ?? twin?.secondaryMuscles)
  return {
    slug: exercise.id,
    source: 'repdb',
    sourceId: exercise.id,
    category: toCategory(exercise.category),
    level: toLevel(exercise.difficulty),
    equipment: toEquipment(exercise.equipment, ...(exercise.additional_required_equipment ?? [])),
    primaryMuscles: primary,
    // Two source muscles can share one of our names, so a helper may already be a main muscle.
    secondaryMuscles: secondary.filter((muscle) => !primary.includes(muscle)),
    met: exercise.met ?? null,
    isHold: exercise.force_type === 'static',
    artSource: frames.length > 0 ? 'repdb' : null,
    artFrames: frames.map((frame) => `repdb/${exercise.id}-${frame}.webp`),
    status: 'draft',
    en: {
      name: exercise.name_en,
      instructions: exercise.instructions_en ?? twin?.instructions ?? [],
      cues: (exercise.tips_en ?? []).slice(0, 3),
    },
  }
}

function fromFreeDb(exercise: FreeDbExercise): ImportedExercise {
  const primary = toMuscles(exercise.primaryMuscles)
  return {
    slug: toSlug(exercise.id),
    source: 'free-exercise-db',
    sourceId: exercise.id,
    category: toCategory(exercise.category),
    level: toLevel(exercise.level),
    equipment: toEquipment(exercise.equipment),
    primaryMuscles: primary,
    secondaryMuscles: toMuscles(exercise.secondaryMuscles).filter((muscle) => !primary.includes(muscle)),
    met: null,
    isHold: exercise.force === 'static',
    artSource: exercise.images.length > 0 ? 'free-exercise-db' : null,
    artFrames: exercise.images,
    status: 'draft',
    en: { name: exercise.name, instructions: exercise.instructions, cues: [] },
  }
}

/**
 * One list from both sources. RepDB wins for every field it has.
 * `reversedFrames` names RepDB exercises whose pictures start in the effort position.
 */
export function mergeSources(
  repDb: RepDbExercise[],
  freeDb: FreeDbExercise[],
  aliases: Record<string, string>,
  reversedFrames: string[] = [],
): ImportedExercise[] {
  const byId = new Map(freeDb.map((exercise) => [exercise.id, exercise]))
  const byName = new Map(freeDb.map((exercise) => [normalizeName(exercise.name), exercise]))
  const joined = new Set<string>()

  const main = repDb.map((exercise) => {
    const twin = byId.get(aliases[exercise.id]) ?? byName.get(normalizeName(exercise.name_en))
    if (twin) joined.add(twin.id)
    const item = fromRepDb(exercise, twin)
    return reversedFrames.includes(item.slug) ? { ...item, artFrames: item.artFrames.toReversed() } : item
  })
  return [...main, ...freeDb.filter((exercise) => !joined.has(exercise.id)).map(fromFreeDb)]
}
