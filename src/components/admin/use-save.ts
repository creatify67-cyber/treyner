import { useEffect, useState, useTransition } from 'react'
import type { SaveProblem, SaveResult } from '@/lib/exercises/types'

type Outcome = 'saved' | SaveProblem | null
export type SharedVersion = readonly [string | null, (version: string) => void]

/**
 * Saves one form against the version it was opened with. After a failed save the form keeps
 * everything that was typed, and after someone else's save it refuses to overwrite.
 */
export function useSave(firstVersion: string | null, shared?: SharedVersion) {
  const own = useState(firstVersion)
  // Forms that save the same row share its version, so one form's save is not another's conflict.
  const [version, setVersion] = shared ?? own
  const [outcome, setOutcome] = useState<Outcome>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, startSaving] = useTransition()

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return {
    outcome,
    dirty,
    saving,
    edited() {
      setDirty(true)
      setOutcome(null)
    },
    save(send: (version: string | null) => Promise<SaveResult>) {
      startSaving(async () => {
        const result = await send(version).catch((): SaveResult => ({ ok: false, reason: 'invalid' }))
        startSaving(() => {
          if (result.ok) {
            setVersion(result.updatedAt)
            setDirty(false)
          }
          setOutcome(result.ok ? 'saved' : result.reason)
        })
      })
    },
  }
}
