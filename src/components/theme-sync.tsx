'use client'

import { useLocale } from 'next-intl'
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { THEME_COLORS, THEME_KEY, themes, type Theme } from './theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'
export const CHANGED = 'treyner:theme'

function subscribe(notify: () => void) {
  const media = window.matchMedia(DARK_QUERY)
  media.addEventListener('change', notify)
  window.addEventListener('storage', notify)
  window.addEventListener(CHANGED, notify)
  return () => {
    media.removeEventListener('change', notify)
    window.removeEventListener('storage', notify)
    window.removeEventListener(CHANGED, notify)
  }
}

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    return themes.find((theme) => theme === stored) ?? 'system'
  } catch {
    return 'system'
  }
}

export const useTheme = (): Theme => useSyncExternalStore(subscribe, readTheme, () => 'system' as const)

/** Keeps every page in the chosen theme, also when the phone goes dark or the language changes. */
export function ThemeSync() {
  const theme = useTheme()
  const locale = useLocale()
  const deviceIsDark = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DARK_QUERY).matches,
    () => null,
  )

  useLayoutEffect(() => {
    if (deviceIsDark === null) return
    const dark = theme === 'dark' || (theme === 'system' && deviceIsDark)
    document.documentElement.classList.toggle('dark', dark)
    // The phone's own bars follow a theme chosen here too.
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = dark ? THEME_COLORS.dark : THEME_COLORS.light
    // A new language draws the page's root again, without the class.
  }, [theme, deviceIsDark, locale])
  return null
}
