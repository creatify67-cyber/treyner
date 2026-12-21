import { BookOpen, ChartColumn, Dumbbell, House } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

const items = [
  { href: '/', key: 'home', Icon: House },
  { href: '/workouts', key: 'workouts', Icon: Dumbbell },
  { href: '/exercises', key: 'exercises', Icon: BookOpen },
  { href: '/progress', key: 'progress', Icon: ChartColumn },
] as const

const isCurrent = (href: string, pathname: string | null) =>
  pathname !== null &&
  (href === '/' ? pathname === '/' : pathname.startsWith(href) || (href === '/progress' && pathname.startsWith('/history')))

/** Thumb-reach navigation along the bottom of the screen. `pathname` marks the current page once it is known. */
export function AppNav({ pathname }: { pathname: string | null }) {
  const t = useTranslations('Library')
  return (
    <nav
      aria-label={t('nav')}
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map(({ href, key, Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isCurrent(href, pathname) ? 'page' : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              <Icon aria-hidden className="size-5" />
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
