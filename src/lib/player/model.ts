import { reduce, start, view, type PlayerEvent, type PlayerItem, type PlayerState } from './machine'

/** The player plus what the screen adds: which learn card is open. */
export type Model = { player: PlayerState | null; now: number; learning: number | null; logId: string | null }

export type Action =
  | { type: 'start'; now: number; items: PlayerItem[]; seen: ReadonlySet<string>; logId: string }
  | (PlayerEvent & { seen: ReadonlySet<string> })
  | { type: 'learned'; now: number }
  /** The page is no longer on screen. `left` when the person chose to end the workout. */
  | { type: 'away'; now: number; left: boolean }

export const empty: Model = { player: null, now: 0, learning: null, logId: null }

/** Meeting an exercise for the first time pauses the clock and opens its learn card. */
function openLearnCard(model: Model, seen: ReadonlySet<string>, now: number): Model {
  if (!model.player || model.learning !== null) return model
  const current = view(model.player, now)
  if (current.finished || current.step.kind !== 'exercise') return model
  if (seen.has(model.player.items[current.step.item].exerciseId)) return model
  return { ...model, player: reduce(model.player, { type: 'pause', now }), learning: current.step.item }
}

export function update(model: Model, action: Action): Model {
  if (action.type === 'start') {
    const fresh = { player: start(action.items, action.now), now: action.now, learning: null, logId: action.logId }
    return openLearnCard(fresh, action.seen, action.now)
  }
  if (!model.player) return model
  if (action.type === 'away') {
    // Next.js keeps a page it leaves and may show it again: over means a fresh start, otherwise pause.
    if (action.left || model.player.finishedAt !== null) return empty
    return { ...model, player: reduce(model.player, { type: 'pause', now: action.now }), now: action.now }
  }
  if (action.type === 'learned') {
    return { ...model, player: reduce(model.player, { type: 'resume', now: action.now }), now: action.now, learning: null }
  }
  const { seen, ...event } = action
  const player = reduce(model.player, event)
  if (player === model.player && event.now === model.now) return model
  return openLearnCard({ ...model, player, now: event.now }, seen, event.now)
}
