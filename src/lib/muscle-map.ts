import type { BodyState } from 'body-muscles'
import type { Muscle } from '@/lib/import/types'

const both = (...names: string[]) => names.flatMap((name) => [`${name}-left`, `${name}-right`])

/** Our muscle names drawn as `body-muscles` regions. The rotator cuff sits under other muscles and has no region. */
const regions: Record<Muscle, string[]> = {
  neck: [...both('neck'), 'nape'],
  traps: both('traps-upper'),
  'upper-back': both('traps-mid', 'traps-lower'),
  lats: both('lats-upper', 'lats-mid', 'lats-lower'),
  'lower-back': [...both('lower-back-erectors', 'lower-back-ql'), 'spine'],
  chest: both('chest-upper', 'chest-lower'),
  serratus: both('serratus-anterior'),
  'front-delts': both('shoulder-front'),
  'side-delts': both('shoulder-side'),
  'rear-delts': both('deltoid-rear'),
  'rotator-cuff': [],
  biceps: both('biceps'),
  triceps: both('triceps-long', 'triceps-lateral'),
  forearms: both('forearm', 'forearm-flexors', 'forearm-extensors'),
  abs: both('abs-upper', 'abs-lower'),
  obliques: both('obliques'),
  'hip-flexors': both('hip-flexor'),
  glutes: both('gluteus-maximus'),
  abductors: both('gluteus-medius'),
  adductors: both('adductors'),
  quads: both('quads'),
  hamstrings: both('hamstrings-medial', 'hamstrings-lateral'),
  calves: both('calves-gastroc-medial', 'calves-gastroc-lateral', 'calves-soleus'),
  shins: both('tibialis-anterior'),
}

const owner = new Map(
  Object.entries(regions).flatMap(([muscle, list]) => list.map((region) => [region, muscle as Muscle])),
)

export const regionsFor = (muscle: Muscle): string[] => regions[muscle]

export const muscleForRegion = (region: string): Muscle | null => owner.get(region) ?? null

export const MAIN = 8
export const HELPER = 3

/** Colours main muscles strongly and helpers lightly; `chosen` is outlined. */
export function bodyState(main: readonly Muscle[], helpers: readonly Muscle[], chosen?: Muscle | null): BodyState {
  const state: BodyState = {}
  const paint = (list: readonly Muscle[], intensity: number) => {
    for (const muscle of list) {
      for (const region of regions[muscle] ?? []) state[region] = { intensity, selected: false }
    }
  }
  paint(helpers, HELPER)
  paint(main, MAIN)
  if (chosen) {
    for (const region of regions[chosen] ?? []) {
      state[region] = { intensity: state[region]?.intensity ?? 0, selected: true }
    }
  }
  return state
}
