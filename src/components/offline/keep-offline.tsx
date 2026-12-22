'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import { keepThisPage, registerWorker } from '@/lib/offline/worker'

const quietly = (work: Promise<unknown>) => void work.catch(() => {})

/** Starts the service worker once the page has loaded, and tells it about each page opened. */
export function KeepOffline() {
  const pathname = usePathname()

  useEffect(() => {
    const start = () => quietly(registerWorker())
    const taken = () => quietly(keepThisPage())
    if (document.readyState === 'complete') start()
    else window.addEventListener('load', start, { once: true })
    // A new worker has not heard about this page yet.
    navigator.serviceWorker?.addEventListener('controllerchange', taken)
    return () => {
      window.removeEventListener('load', start)
      navigator.serviceWorker?.removeEventListener('controllerchange', taken)
    }
  }, [])

  useEffect(() => quietly(keepThisPage()), [pathname])
  return null
}
