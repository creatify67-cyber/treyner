'use client'

import { useEffect } from 'react'
import { visitToday } from '@/lib/dashboard/visit'
import { syncNow } from '@/lib/logs/sync'

/** Sends what waits on the phone when a page opens and whenever the connection comes back. */
export function SyncLogs({ owner }: { owner: string }) {
  useEffect(() => {
    const sync = () => {
      void visitToday(owner)
      void syncNow(owner)
    }
    // An app left open overnight is a new visit when somebody looks at it again.
    const seen = () => document.visibilityState === 'visible' && void visitToday(owner)
    sync()
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', seen)
    return () => {
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', seen)
    }
  }, [owner])
  return null
}
