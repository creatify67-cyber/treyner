import { useCallback, useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { SYNCED_EVENT, syncNow } from './sync'
import { GUEST } from './types'

/**
 * What this phone holds for `owner`, or null until it is read. It is read again, and the page's own
 * data refreshed, whenever something reaches the account. `read` must be the same function each time.
 */
export function usePhone<T>(owner: string, read: (owner: string) => Promise<T[]>) {
  const router = useRouter()
  const [items, setItems] = useState<T[] | null>(null)
  const reload = useCallback(
    // Storage can be off, as in some private windows: then only the account's data shows.
    () => read(owner).then(setItems, () => setItems([])),
    [owner, read],
  )

  useEffect(() => {
    const changed = () => {
      void reload()
      router.refresh()
    }
    void reload()
    if (owner !== GUEST) void syncNow(owner)
    window.addEventListener(SYNCED_EVENT, changed)
    return () => window.removeEventListener(SYNCED_EVENT, changed)
  }, [owner, reload, router])

  return { items, reload }
}
