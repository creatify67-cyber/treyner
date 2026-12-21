import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { ProgressView } from '@/components/progress/progress-view'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listBody } from '@/lib/body/queries'
import { listDayLogs } from '@/lib/logs/queries'
import { GUEST } from '@/lib/logs/types'
import { listUserPlans } from '@/lib/plans/user-queries'
import { listTrained } from '@/lib/progress/queries'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Progress.title')

export default function ProgressPage() {
  const t = useTranslations('Progress')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Results />
      </Suspense>
    </main>
  )
}

async function Results() {
  const user = await getCurrentUser()
  if (!user) return <ProgressView key={GUEST} owner={GUEST} logs={[]} trained={[]} body={[]} plans={[]} />
  const [logs, trained, body, plans] = await Promise.all([listDayLogs(), listTrained(), listBody(), listUserPlans()])
  return <ProgressView key={user.id} owner={user.id} logs={logs} trained={trained} body={body} plans={plans} />
}
