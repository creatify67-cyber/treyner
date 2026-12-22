import { ChevronLeft } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { Measurements } from '@/components/progress/measurements'
import { Link } from '@/i18n/navigation'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listBody } from '@/lib/body/queries'
import { GUEST } from '@/lib/logs/types'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Body.title')

export default function BodyPage() {
  const t = useTranslations('Body')
  const progress = useTranslations('Progress')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <div>
        <Link href="/progress" className="-ml-1 inline-flex min-h-11 items-center gap-1 text-primary">
          <ChevronLeft aria-hidden className="size-5" />
          {progress('title')}
        </Link>
        <h1 className="text-3xl font-bold">{t('title')}</h1>
      </div>
      <Suspense fallback={<ListSkeleton />}>
        <Entries />
      </Suspense>
    </main>
  )
}

async function Entries() {
  const user = await getCurrentUser()
  return <Measurements key={user?.id ?? GUEST} owner={user?.id ?? GUEST} account={user ? await listBody() : []} />
}
