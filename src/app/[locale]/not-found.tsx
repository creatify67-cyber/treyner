import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'

export default function NotFoundPage() {
  const t = useTranslations('NotFound')

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <Link href="/" className="inline-flex min-h-11 min-w-11 items-center text-primary underline underline-offset-4 self-start">
        {t('home')}
      </Link>
    </main>
  )
}
