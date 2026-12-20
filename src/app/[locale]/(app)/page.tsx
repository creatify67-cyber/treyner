import { useTranslations } from 'next-intl'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ThemeToggle } from '@/components/theme-toggle'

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
    </main>
  )
}
