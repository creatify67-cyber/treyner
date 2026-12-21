import { useCallback, useEffect, useState } from 'react'
import { useRouter } from '@/i18n/navigation'
import { SYNCED_EVENT, syncNow } from './sync'
import { GUEST } from './types'

/**
 * What this phone holds for `owner`, or null until it is read. It is read again, and the page's own
 * data refreshed, whenever something reaches the account. `read` and `empty`, which stands in when
 * storage is off, must be the same each time.
 */
export function usePhone<T>(owner: string, read: (owner: string) => Promise<T>, empty: T) {
  const router = useRouter()
  const [items, setItems] = useState<T | null>(null)
  const reload = useCallback(
    // Storage can be off, as in some private windows: then only the account's data shows.
    () => read(owner).then((found) => setItems(() => found), () => setItems(() => empty)),
    [owner, read, empty],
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
