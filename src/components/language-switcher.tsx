'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState } from 'react'
import { getPathname, usePathname } from '@/i18n/navigation'
import { routing, type Locale } from '@/i18n/routing'
import { SelectField } from './select-field'

// Each language is written in itself so people can find their own.
const names: Record<Locale, string> = { uz: 'Oʻzbekcha', ru: 'Русский', en: 'English' }

export function LanguageSwitcher() {
  const t = useTranslations('Language')
  const locale = useLocale()
  const pathname = usePathname()
  const [leaving, setLeaving] = useState(false)

  return (
    <SelectField
      testId="language-switcher"
      label={t('label')}
      value={locale}
      disabled={leaving}
      options={routing.locales.map((value) => ({ value, label: names[value], lang: value }))}
      onChange={(value) => {
        setLeaving(true)
        // The page loads afresh: Safari adds the app to the home screen in the language a page came with.
        // The address names the language, also Uzbek, so the server remembers it and then tidies the address.
        window.location.replace(getPathname({ href: pathname, locale: value as Locale, forcePrefix: true }))
      }}
    />
  )
}
