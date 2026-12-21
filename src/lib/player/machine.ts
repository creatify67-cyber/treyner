import type { Tempo } from '@/lib/exercises/types'
import { DEFAULT_WEIGHT_KG, estimateKcal } from './kcal'

// The player as pure functions. Time always comes from a clock reading (`now`, in ms), never from
// counting ticks, so a phone that sleeps or a hidden tab picks up exactly where the clock says.

export type PlayerItem = {
  exerciseId: string
  reps: number | null
  seconds: number | null
  restSeconds: number
  met: number | null
  tempo: Tempo
}

export const GET_READY_SECONDS = 5
export const EXTRA_REST_SECONDS = 20

export type Step =
  | { kind: 'ready'; seconds: number }
  | { kind: 'exercise'; item: number }
  | { kind: 'rest'; after: number; seconds: number }

export function buildSteps(items: readonly PlayerItem[]): Step[] {
  const steps: Step[] = [{ kind: 'ready', seconds: GET_READY_SECONDS }]
  items.forEach((item, index) => {
    steps.push({ kind: 'exercise', item: index })
    if (index < items.length - 1 && item.restSeconds > 0) steps.push({ kind: 'rest', after: index, seconds: item.restSeconds })
  })
  return steps
}

type Result = { status: 'pending' | 'done' | 'skipped'; activeMs: number }

export type PlayerState = {
  items: PlayerItem[]
  steps: Step[]
  index: number
  /** When the current stretch of the step began running. */
  stepStart: number
  /** Time counted in this step before the last pause. */
  stepElapsed: number
  extraRestMs: number
  paused: boolean
  pausedSince: number | null
  pausedMs: number
  startedAt: number
  lastNow: number
  finishedAt: number | null
  results: Result[]
}

export type PlayerEvent = { now: number } & (
  | { type: 'tick' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'done' }
  | { type: 'skip' }
  | { type: 'back' }
  | { type: 'addRest' }
)

export function start(items: PlayerItem[], now: number): PlayerState {
  return {
    items,
    steps: buildSteps(items),
    index: 0,
    stepStart: now,
    stepElapsed: 0,
    extraRestMs: 0,
    paused: false,
    pausedSince: null,
    pausedMs: 0,
    startedAt: now,
    lastNow: now,
    finishedAt: null,
    results: items.map(() => ({ status: 'pending', activeMs: 0 })),
  }
}

/** How long the current step lasts in ms; null while it waits for "done". */
function stepLength(state: PlayerState): number | null {
  const step = state.steps[state.index]
  if (step.kind === 'ready') return step.seconds * 1000
  if (step.kind === 'rest') return step.seconds * 1000 + state.extraRestMs
  const seconds = state.items[step.item].seconds
  return seconds === null ? null : seconds * 1000
}

const elapsedAt = (state: PlayerState, at: number) => state.stepElapsed + (state.paused ? 0 : Math.max(0, at - state.stepStart))

function moveTo(state: PlayerState, index: number, at: number): PlayerState {
  if (index >= state.steps.length) return { ...state, finishedAt: at, lastNow: at }
  return { ...state, index, stepStart: at, stepElapsed: 0, extraRestMs: 0 }
}

/** Ends the current step and starts the next one at `at`. */
function complete(state: PlayerState, at: number, how: 'done' | 'skipped'): PlayerState {
  const step = state.steps[state.index]
  if (step.kind !== 'exercise') return moveTo(state, state.index + 1, at)
  const results = [...state.results]
  results[step.item] = how === 'done' ? { status: 'done', activeMs: elapsedAt(state, at) } : { status: 'skipped', activeMs: 0 }
  return moveTo({ ...state, results }, state.index + 1, at)
}

/** Finishes every timed step that ran out by `now`, each at the moment it ran out. */
function catchUp(state: PlayerState, now: number): PlayerState {
  let current = state
  while (current.finishedAt === null && !current.paused) {
    const length = stepLength(current)
    if (length === null) break
    const endsAt = current.stepStart + (length - current.stepElapsed)
    if (now < endsAt) break
    // Counted up to the moment it ran out, which is exactly its length.
    current = complete(current, endsAt, 'done')
  }
  return current
}

export function reduce(state: PlayerState, event: PlayerEvent): PlayerState {
  if (state.finishedAt !== null) return state
  const { now } = event
  const current = { ...catchUp(state, now), lastNow: now }
  if (current.finishedAt !== null) return current
  const step = current.steps[current.index]

  switch (event.type) {
    case 'tick':
      return current
    case 'pause':
      return current.paused ? current : { ...current, paused: true, pausedSince: now, stepElapsed: elapsedAt(current, now) }
    case 'resume':
      return current.paused
        ? { ...current, paused: false, stepStart: now, pausedMs: current.pausedMs + now - (current.pausedSince ?? now), pausedSince: null }
        : current
    case 'done':
      return complete(current, now, 'done')
    case 'skip':
      return complete(current, now, 'skipped')
    case 'addRest':
      return step.kind === 'rest' ? { ...current, extraRestMs: current.extraRestMs + EXTRA_REST_SECONDS * 1000 } : current
    case 'back': {
      if (step.kind === 'ready') return current
      const item = step.kind === 'rest' ? step.after : Math.max(0, step.item - 1)
      const index = current.steps.findIndex((other) => other.kind === 'exercise' && other.item === item)
      const results = current.results.map((result, at) => (at >= item ? { status: 'pending' as const, activeMs: 0 } : result))
      return { ...current, results, index, stepStart: now, stepElapsed: 0, extraRestMs: 0 }
    }
  }
}

export type PlayerView = {
  index: number
  step: Step
  /** The exercise on screen, or the next one during get ready and rest. */
  item: number | null
  paused: boolean
  finished: boolean
  elapsedMs: number
  remainingMs: number | null
  /** Whole seconds left, as a countdown shows them. */
  remaining: number | null
}

export function view(state: PlayerState, now: number): PlayerView {
  const current = catchUp(state, now)
  const step = current.steps[current.index]
  const finished = current.finishedAt !== null
  const length = stepLength(current)
  const elapsedMs = finished ? 0 : elapsedAt(current, now)
  const remainingMs = finished || length === null ? null : Math.max(0, length - elapsedMs)
  const next = current.steps.slice(current.index).find((other) => other.kind === 'exercise')
  return {
    index: current.index,
    step,
    item: step.kind === 'exercise' ? step.item : next?.kind === 'exercise' ? next.item : null,
    paused: current.paused,
    finished,
    elapsedMs,
    remainingMs,
    remaining: remainingMs === null ? null : Math.ceil(remainingMs / 1000),
  }
}

export type Beep = 'count' | 'go'

/** Sounds owed between two moments: a count at 3, 2 and 1 seconds left, and a go when an exercise starts. */
export function beepsDue(before: PlayerView, after: PlayerView): Beep[] {
  if (after.finished || after.paused) return []
  if (after.index !== before.index) return after.step.kind === 'exercise' ? ['go'] : []
  const was = before.remainingMs
  const is = after.remainingMs
  if (was === null || is === null) return []
  return [3, 2, 1].filter((second) => was > second * 1000 && is <= second * 1000).map(() => 'count')
}

export type ExerciseResult = {
  position: number
  exerciseId: string
  repsDone: number | null
  secondsDone: number | null
  skipped: boolean
  activeSeconds: number
}

export type Summary = { durationSeconds: number; activeSeconds: number; kcal: number; exercises: ExerciseResult[] }

/** Totals for the finish screen and the log. Exercises not finished count as skipped. */
export function summary(state: PlayerState, weightKg = DEFAULT_WEIGHT_KG, now = state.finishedAt ?? state.lastNow): Summary {
  const current = catchUp(state, now)
  const end = current.finishedAt ?? now
  const pausedMs = current.pausedMs + (current.paused && current.pausedSince !== null ? end - current.pausedSince : 0)
  const exercises = current.items.map((item, position): ExerciseResult => {
    const result = current.results[position]
    const done = result.status === 'done'
    return {
      position,
      exerciseId: item.exerciseId,
      repsDone: done && item.reps !== null ? item.reps : null,
      secondsDone: done && item.seconds !== null ? Math.round(result.activeMs / 1000) : null,
      skipped: !done,
      activeSeconds: done ? result.activeMs / 1000 : 0,
    }
  })
  const kcal = exercises.reduce(
    (sum, exercise) => sum + estimateKcal(current.items[exercise.position].met, weightKg, exercise.activeSeconds),
    0,
  )
  return {
    durationSeconds: Math.max(0, Math.round((end - current.startedAt - pausedMs) / 1000)),
    activeSeconds: Math.round(exercises.reduce((sum, exercise) => sum + exercise.activeSeconds, 0)),
    kcal: Math.round(kcal * 10) / 10,
    exercises,
  }
}
