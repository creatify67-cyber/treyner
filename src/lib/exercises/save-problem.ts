import type { SaveProblem } from './types'

/** Turns a database error into something we can explain. */
export function saveProblem({ code, message }: { code?: string; message: string }): SaveProblem {
  if (code === '23514' && /exercise_incomplete|workout_incomplete|reviewed_text_is_complete/.test(message)) return 'incomplete'
  if (code === '23505' && message.includes('workouts_slug_key')) return 'taken'
  if (code === '23505') return 'conflict'
  if (code === '42501') return 'forbidden'
  return 'invalid'
}
