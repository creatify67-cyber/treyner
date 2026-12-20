import type { Level, Muscle } from './types.ts'

/** Same result for names that differ only in case, spacing, punctuation or plural. */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .map((word) => word.replace(/(?<!s)s$/, ''))
    .join('')
}

export const toSlug = (text: string) =>
  text.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const levels: Record<string, Level> = {
  beginner: 'beginner',
  intermediate: 'intermediate',
  advanced: 'advanced',
  expert: 'advanced',
}

export function toLevel(level: string): Level {
  const known = levels[level]
  if (!known) throw new Error(`unknown level: ${level}`)
  return known
}

const equipmentNames: Record<string, string> = {
  bands: 'resistance-band',
  kettlebells: 'kettlebell',
  'e-z curl bar': 'ez-bar',
  'exercise ball': 'stability-ball',
  'foam roll': 'foam-roller',
}

export function toEquipment(...items: (string | null | undefined)[]): string[] {
  const needed = items.filter((item): item is string => !!item && item !== 'body only')
  return [...new Set(needed.map((item) => equipmentNames[item] ?? toSlug(item)))]
}

export const toCategory = (category: string) =>
  category === 'olympic weightlifting' ? 'olympic' : toSlug(category)

const muscleNames: Record<string, Muscle> = {
  // RepDB
  gluteus_maximus: 'glutes',
  gluteus_medius: 'glutes',
  quadriceps: 'quads',
  erector_spinae: 'lower-back',
  quadratus_lumborum: 'lower-back',
  trapezius: 'traps',
  rhomboids: 'upper-back',
  latissimus_dorsi: 'lats',
  rectus_abdominis: 'abs',
  transverse_abdominis: 'abs',
  pectoralis_major: 'chest',
  serratus_anterior: 'serratus',
  anterior_deltoid: 'front-delts',
  lateral_deltoid: 'side-delts',
  posterior_deltoid: 'rear-delts',
  infraspinatus_teres_minor: 'rotator-cuff',
  supraspinatus: 'rotator-cuff',
  biceps_brachii: 'biceps',
  brachialis: 'biceps',
  triceps_brachii: 'triceps',
  brachioradialis: 'forearms',
  forearm_flexors: 'forearms',
  forearm_extensors: 'forearms',
  hip_flexors: 'hip-flexors',
  gastrocnemius: 'calves',
  soleus: 'calves',
  tibialis_anterior: 'shins',
  // free-exercise-db, which does not split the shoulder or back as finely
  abdominals: 'abs',
  'lower back': 'lower-back',
  'middle back': 'upper-back',
  shoulders: 'front-delts',
  glutes: 'glutes',
  // the same word in both
  abductors: 'abductors',
  adductors: 'adductors',
  biceps: 'biceps',
  calves: 'calves',
  chest: 'chest',
  forearms: 'forearms',
  hamstrings: 'hamstrings',
  lats: 'lats',
  neck: 'neck',
  obliques: 'obliques',
  traps: 'traps',
  triceps: 'triceps',
}

export function toMuscles(names: string[] = []): Muscle[] {
  return [
    ...new Set(
      names.map((name) => {
        const known = muscleNames[name]
        if (!known) throw new Error(`unknown muscle: ${name}`)
        return known
      }),
    ),
  ]
}
