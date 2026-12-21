import type { SaveProblem } from './types'

/** Turns a database error into something we can explain. */
export function saveProblem({ code, message }: { code?: string; message: string }): SaveProblem {
  if (code === '23514' && /exercise_incomplete|workout_incomplete|plan_incomplete|announcement_incomplete|lesson_incomplete|reviewed_text_is_complete/.test(message)) return 'incomplete'
  if (code === '23505' && /(workouts|plans|lessons)_slug_key/.test(message)) return 'taken'
  if (code === '23505') return 'conflict'
  if (code === '42501' || (code === '23514' && /own_account/.test(message))) return 'forbidden'
  return 'invalid'
}
