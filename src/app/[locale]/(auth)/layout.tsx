import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { Link } from '@/i18n/navigation'

export default function AuthLayout({ children }: LayoutProps<'/[locale]'>) {
  const t = useTranslations('App')

  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-4 py-6">
      <Link href="/" className="flex min-h-11 items-center self-start text-lg font-bold text-primary">
        {t('name')}
      </Link>
      <Suspense>{children}</Suspense>
    </main>
  )
}
