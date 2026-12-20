'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { usePathname, useRouter } from '@/i18n/navigation'
import { routing, type Locale } from '@/i18n/routing'
import { SelectField } from './select-field'

// Each language is written in itself so people can find their own.
const names: Record<Locale, string> = { uz: 'Oʻzbekcha', ru: 'Русский', en: 'English' }

export function LanguageSwitcher() {
  const t = useTranslations('Language')
  const locale = useLocale()
  const pathname = usePathname()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <SelectField
      testId="language-switcher"
      label={t('label')}
      value={locale}
      disabled={pending}
      options={routing.locales.map((value) => ({ value, label: names[value], lang: value }))}
      onChange={(value) =>
        startTransition(() => router.replace(pathname, { locale: value as Locale }))
      }
    />
  )
}
