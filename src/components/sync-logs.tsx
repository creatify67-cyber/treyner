'use client'

import { useEffect } from 'react'
import { syncNow } from '@/lib/logs/sync'

/** Sends waiting workouts when a page opens and whenever the connection comes back. */
export function SyncLogs({ owner }: { owner: string }) {
  useEffect(() => {
    const sync = () => void syncNow(owner)
    sync()
    window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [owner])
  return null
}
