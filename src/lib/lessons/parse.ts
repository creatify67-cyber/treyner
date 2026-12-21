import { isId } from '@/lib/exercises/parse'
import { muscles, type Muscle } from '@/lib/import/types'
import { isRecord, toSlug } from '@/lib/workouts/parse'

const slugOf = (value: unknown) => {
  const slug = typeof value === 'string' && value.length <= 200 ? toSlug(value) : ''
  return slug && slug.length <= 80 ? slug : null
}
const isMuscles = (value: unknown): value is Muscle[] =>
  Array.isArray(value) && value.length <= muscles.length && value.every((item) => muscles.includes(item as Muscle))

export function parseNewLesson(value: unknown): { slug: string } | null {
  const slug = isRecord(value) ? slugOf(value.slug) : null
  return slug ? { slug } : null
}

/** Address, place in the list, figure and body map, as the table takes them. */
export function parseLesson(value: unknown) {
  if (!isRecord(value)) return null
  const { id, position, exerciseId, mainMuscles, helperMuscles } = value
  const slug = slugOf(value.slug)
  if (!isId(id) || !slug || !(exerciseId === null || isId(exerciseId)) || !isMuscles(mainMuscles) || !isMuscles(helperMuscles)) return null
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > 999) return null
  return {
    id,
    slug,
    position,
    exercise_id: exerciseId,
    main_muscles: mainMuscles,
    helper_muscles: helperMuscles.filter((muscle) => !mainMuscles.includes(muscle)),
  }
}
