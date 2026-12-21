import type { PublicWorkout } from '@/lib/content/types'
import type { Level } from '@/lib/import/types'
import type { Answers } from './types'

export type StarterWorkout = Pick<PublicWorkout, 'id' | 'slug' | 'level' | 'goal' | 'body_area' | 'equipment'>

const WEEKS = 4
const ranks: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 }

const patterns = [[0], [0, 3], [0, 2, 4], [0, 1, 3, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]]
/** Which days of a week to train on, counted from the day the plan starts. */
export const trainingDays = (perWeek: number): number[] => patterns[Math.min(Math.max(perWeek, 1), 7) - 1]

/** What the person can do: their equipment, and nothing above their level unless there is nothing else. */
function fitting(answers: Answers, workouts: readonly StarterWorkout[]) {
  const doable = workouts.filter((workout) => workout.equipment.every((item) => answers.equipment.includes(item)))
  const easyEnough = doable.filter((workout) => ranks[workout.level] <= ranks[answers.level])
  if (easyEnough.length > 0) return easyEnough
  const easiest = Math.min(...doable.map((workout) => ranks[workout.level]))
  return doable.filter((workout) => ranks[workout.level] === easiest)
}

function points({ goal, level, focusAreas }: Answers, workout: StarterWorkout) {
  const wholeBody = workout.body_area === 'full-body'
  const area = focusAreas.length === 0 ? (wholeBody ? 2 : 1) : focusAreas.includes(workout.body_area) ? 2 : wholeBody ? 1 : 0
  return (workout.goal === goal ? 3 : 0) + area + (workout.level === level ? 1 : 0)
}

/** Four weeks of workout ids, null for rest, by simple rules. Empty when no workout fits. */
export function starterPlan(answers: Answers, workouts: readonly StarterWorkout[]): (string | null)[] {
  const choices = fitting(answers, workouts).sort((a, b) => a.slug.localeCompare(b.slug, 'en'))
  if (choices.length === 0) return []

  const training = new Set(trainingDays(answers.daysPerWeek))
  const uses = new Map<string, number>()
  let last: { workout: StarterWorkout; day: number } | null = null
  const days: (string | null)[] = []
  for (let day = 0; day < WEEKS * 7; day += 1) {
    if (!training.has(day % 7)) {
      days.push(null)
      continue
    }
    const score = (workout: StarterWorkout) => {
      const dayAfter = last !== null && last.day === day - 1
      return points(answers, workout) - 2 * (uses.get(workout.id) ?? 0) - (dayAfter && last!.workout.body_area === workout.body_area ? 2 : 0)
    }
    const open = choices.length > 1 ? choices.filter((workout) => workout.id !== last?.workout.id) : choices
    const best = open.reduce((top, workout) => (score(workout) > score(top) ? workout : top))
    uses.set(best.id, (uses.get(best.id) ?? 0) + 1)
    last = { workout: best, day }
    days.push(best.id)
  }
  return days
}
