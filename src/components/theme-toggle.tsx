'use client'

import { useTranslations } from 'next-intl'
import { SelectField } from './select-field'
import { THEME_KEY, themes } from './theme'
import { CHANGED, useTheme } from './theme-sync'

export function ThemeToggle() {
  const t = useTranslations('Theme')
  const theme = useTheme()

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
