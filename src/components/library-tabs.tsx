import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

const tabs = ['workouts', 'plans', 'exercises'] as const

export function LibraryTabs({ current }: { current: (typeof tabs)[number] }) {
  const t = useTranslations('Library')
  return (
    <nav aria-label={t('library')}>
      <ul className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
        {tabs.map((tab) => (
          <li key={tab}>
            <Link
              href={`/${tab}`}
              aria-current={tab === current ? 'page' : undefined}
              className="flex min-h-11 items-center justify-center rounded-lg px-1 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            >
              {t(tab)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
