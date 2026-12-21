import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { getSettings } from '@/lib/settings/queries'

const tabs = ['workouts', 'plans', 'exercises', 'lessons'] as const

export async function LibraryTabs({ current }: { current: (typeof tabs)[number] }) {
  const [t, { flags }] = await Promise.all([getTranslations('Library'), getSettings()])
  return (
    <nav aria-label={t('library')}>
      {/* As wide as their words need: four equal tabs would not fit the longest one on a small phone. */}
      <ul className="flex gap-1 rounded-xl bg-muted p-1">
        {tabs
          .filter((tab) => tab !== 'lessons' || flags.lessons)
          .map((tab) => (
            <li key={tab} className="flex-auto">
              <Link
                href={`/${tab}`}
                aria-current={tab === current ? 'page' : undefined}
                className="flex min-h-11 items-center justify-center rounded-lg px-1 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
              >
                {t(tab)}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  )
}
