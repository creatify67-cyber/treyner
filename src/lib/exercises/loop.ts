import type { Tempo } from './types'

const smooth = (x: number) => x * x * (3 - 2 * x)
const clamp = (x: number) => Math.min(1, Math.max(0, x))

export type Phase = 'down' | 'hold' | 'up'

/** How far into the effort the figure is (0 to 1) at a moment, and what it is doing. */
export function loopAt(seconds: number, { down, hold, up }: Tempo): { progress: number; phase: Phase } {
  const time = seconds % (down + hold + up)
  if (time < down) return { progress: smooth(time / down), phase: 'down' }
  if (time < down + hold) return { progress: 1, phase: 'hold' }
  return { progress: 1 - smooth((time - down - hold) / up), phase: 'up' }
}

/**
 * A frame nobody sees. Not 0: when something on the page goes from 0 to visible while a finger is down,
 * Safari takes the tap for a look at a menu and never sends the click. "Done" was lost that way.
 */
export const UNSEEN = 0.001

/** Opacity per frame. Frames stay sharp and change over in the middle of the step between them. */
export function frameOpacities(progress: number, count: number): number[] {
  if (count < 2) return Array(count).fill(1)
  const position = progress * (count - 1)
  const from = Math.min(Math.floor(position), count - 2)
  const blend = smooth(clamp((position - from - 0.3) / 0.4))
  // The frame underneath stays solid, so the background never shines through.
  return Array.from({ length: count }, (_, index) => (index === from ? 1 : index === from + 1 ? Math.max(UNSEEN, blend) : UNSEEN))
}
