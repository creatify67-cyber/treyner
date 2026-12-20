'use client'

import { useTranslations } from 'next-intl'
import { useLayoutEffect, useSyncExternalStore } from 'react'
import { SelectField } from './select-field'
import { THEME_KEY, themes, type Theme } from './theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'
const CHANGED = 'treyner:theme'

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

export function ThemeToggle() {
  const t = useTranslations('Theme')
  const theme = useSyncExternalStore(subscribe, readTheme, () => 'system' as const)
  const deviceIsDark = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(DARK_QUERY).matches,
    () => null,
  )

  useLayoutEffect(() => {
    if (deviceIsDark === null) return
    const dark = theme === 'dark' || (theme === 'system' && deviceIsDark)
    document.documentElement.classList.toggle('dark', dark)
  }, [theme, deviceIsDark])

  return (
    <SelectField
      testId="theme-toggle"
      label={t('label')}
      value={theme}
      options={themes.map((value) => ({ value, label: t(value) }))}
      onChange={(value) => {
        try {
          localStorage.setItem(THEME_KEY, value)
        } catch {
          // Storage can be blocked; the choice then lasts until reload at most.
        }
        window.dispatchEvent(new Event(CHANGED))
      }}
    />
  )
}
