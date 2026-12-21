import { useSyncExternalStore } from 'react'
import { localDate } from '@/lib/player/local-date'

function subscribe(changed: () => void) {
  const timer = setInterval(changed, 60_000)
  document.addEventListener('visibilitychange', changed)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', changed)
  }
}

/** The phone's own day, also when midnight passes with the page open. Null on the server, which cannot know it. */
export const useToday = (): string | null =>
  useSyncExternalStore(
    subscribe,
    () => localDate(new Date()),
    () => null,
  )
