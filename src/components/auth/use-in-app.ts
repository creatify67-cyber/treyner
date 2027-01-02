'use client'

import { useSyncExternalStore } from 'react'
import { inAppBrowser, type Phone } from '@/lib/auth/in-app'

const never = () => () => {}

const look = (): Phone | null => {
  const here = window as Window & { TelegramWebviewProxy?: unknown; TelegramWebview?: unknown }
  return inAppBrowser({
    userAgent: navigator.userAgent,
    standalone: window.matchMedia('(display-mode: standalone)').matches || ('standalone' in navigator && navigator.standalone === true),
    telegram: Boolean(here.TelegramWebviewProxy ?? here.TelegramWebview),
  })
}

/** The phone whose app shows this page in its own browser, or null. Null on the server. */
export const useInApp = () => useSyncExternalStore(never, look, () => null)
