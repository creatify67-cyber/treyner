import { useTranslations } from 'next-intl'
import { Suspense } from 'react'
import { HistoryList } from '@/components/history-list'
import { ListSkeleton } from '@/components/list-skeleton'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listWorkoutLogs } from '@/lib/logs/queries'
import { GUEST } from '@/lib/logs/types'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('History.title')

export default function HistoryPage() {
  const t = useTranslations('History')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <History />
      </Suspense>
    </main>
  )
}

async function History() {
  const user = await getCurrentUser()
  return <HistoryList key={user?.id ?? GUEST} owner={user?.id ?? GUEST} rows={user ? await listWorkoutLogs() : []} />
}
