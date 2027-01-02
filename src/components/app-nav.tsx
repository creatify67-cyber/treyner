import { ChartColumn, Dumbbell, House, UserRound } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

const items = [
  { href: '/', key: 'home', Icon: House, also: ['/my-plan'] },
  { href: '/workouts', key: 'library', Icon: Dumbbell, also: ['/plans', '/exercises', '/lessons'] },
  { href: '/progress', key: 'progress', Icon: ChartColumn, also: ['/history'] },
  { href: '/profile', key: 'profile', Icon: UserRound, also: ['/credits', '/privacy'] },
] as const

const isCurrent = ({ href, also }: (typeof items)[number], pathname: string | null) =>
  pathname !== null && (pathname === href || (href !== '/' && pathname.startsWith(href)) || also.some((path) => pathname.startsWith(path)))

/** Thumb-reach navigation along the bottom of the screen. `pathname` marks the current page once it is known. */
export function AppNav({ pathname }: { pathname: string | null }) {
  const t = useTranslations('Library')
  return (
    <nav
      aria-label={t('nav')}
      className="fixed inset-x-0 bottom-0 z-10 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <ul className="mx-auto grid max-w-xl" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={isCurrent(item, pathname) ? 'page' : undefined}
              className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary"
            >
              <item.Icon aria-hidden className="size-5" />
              {t(item.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
