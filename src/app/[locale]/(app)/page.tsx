import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { AccountLinks } from '@/components/auth/account-links'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'
import { Link } from '@/i18n/navigation'

export default function HomePage() {
  const t = useTranslations()

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-6">
      <p className="text-lg font-bold text-primary">{t('App.name')}</p>
      <h1 className="text-3xl font-bold">{t('Home.title')}</h1>
      <div className="grid grid-cols-2 gap-3">
        <LanguageSwitcher />
        <ThemeToggle />
      </div>
      <Suspense fallback={<div className="min-h-11" />}>
        <AccountLinks />
      </Suspense>
      <Link href="/credits" className="text-sm text-muted-foreground underline underline-offset-4">
        {t('Credits.title')}
      </Link>
    </main>
  )
}
