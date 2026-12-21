'use client'

import { MuscleMap } from '@/components/muscle-map'
import { useRouter } from '@/i18n/navigation'
import type { Muscle } from '@/lib/import/types'

/** The body map as a picker: tapping a muscle lists what trains it. */
export function MuscleExplorer({ chosen }: { chosen: Muscle | null }) {
  const router = useRouter()
  return (
    <MuscleMap
      main={chosen ? [chosen] : []}
      chosen={chosen}
      caption="hidden"
      className="mx-auto w-full max-w-xs"
      onSelect={(muscle) => router.push({ pathname: '/exercises', query: { muscle } }, { scroll: false })}
    />
  )
}
