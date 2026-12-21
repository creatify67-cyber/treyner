import type { Muscle } from '@/lib/import/types'
import { addDays } from './days'

/** One finished exercise and the muscles it works. */
export type Trained = { logId: string; localDate: string; main: Muscle[]; helpers: Muscle[] }
export type MuscleLevel = 1 | 2 | 3 | 4
export type MuscleScore = { muscle: Muscle; score: number; level: MuscleLevel }

const levelOf = (score: number): MuscleLevel => (score < 2 ? 1 : score < 4 ? 2 : score < 7 ? 3 : 4)

/** How much each muscle was trained lately, most first: 1 per exercise as a main muscle, a half as a helper. */
export function muscleScores(trained: readonly Trained[], today: string, days = 7): MuscleScore[] {
  const since = addDays(today, 1 - days)
  const scores = new Map<Muscle, number>()
  const add = (muscle: Muscle, amount: number) => scores.set(muscle, (scores.get(muscle) ?? 0) + amount)
  for (const { localDate, main, helpers } of trained) {
    if (localDate < since) continue
    for (const muscle of main) add(muscle, 1)
    for (const muscle of helpers) if (!main.includes(muscle)) add(muscle, 0.5)
  }
  return [...scores]
    .map(([muscle, score]) => ({ muscle, score, level: levelOf(score) }))
    .sort((a, b) => b.score - a.score || a.muscle.localeCompare(b.muscle))
}
