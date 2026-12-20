import type { useTranslations } from 'next-intl'

type Names = ReturnType<typeof useTranslations<'Equipment'>>
type Known = Parameters<Names>[0]

/** Offered in filters and the editor. Rarer machines keep their English name. */
export const commonEquipment = [
  'dumbbell', 'resistance-band', 'loop-band', 'pull-up-bar', 'kettlebell', 'barbell', 'ez-bar',
  'flat-bench', 'incline-bench', 'cable', 'machine', 'smith-machine', 'stability-ball',
  'medicine-ball', 'suspension-trainer', 'foam-roller', 'rings', 'bosu-ball', 'other',
] as const satisfies Known[]

export function equipmentName(names: Names, key: string) {
  if (names.has(key as Known)) return names(key as Known)
  const words = key.replaceAll('-', ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}
