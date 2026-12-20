import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

type Props = { pathname: string; query: Record<string, string>; page: number; pages: number }

const linkStyle = 'text-primary underline underline-offset-4'

export function Pager({ pathname, query, page, pages }: Props) {
  const t = useTranslations('Admin')
  if (pages <= 1) return null
  const to = (target: number) => ({ pathname, query: { ...query, page: String(target) } })

  return (
    <nav className="flex items-center gap-6 py-4">
      {page > 1 && (
        <Link href={to(page - 1)} className={linkStyle}>
          {t('previous')}
        </Link>
      )}
      <span className="text-muted-foreground">{t('page', { page, pages })}</span>
      {page < pages && (
        <Link href={to(page + 1)} className={linkStyle}>
          {t('next')}
        </Link>
      )}
    </nav>
  )
}
