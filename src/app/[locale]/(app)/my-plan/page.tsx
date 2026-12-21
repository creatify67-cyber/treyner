import { useTranslations } from 'next-intl'
import { getLocale } from 'next-intl/server'
import { Suspense } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { MyPlan } from '@/components/plans/my-plan'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listPublicWorkouts } from '@/lib/content/queries'
import { listDayLogs } from '@/lib/logs/queries'
import { GUEST } from '@/lib/logs/types'
import { listUserPlans } from '@/lib/plans/user-queries'
import { toPlanWorkout } from '@/lib/plans/workout-info'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Plans.mine')

export default function MyPlanPage() {
  const t = useTranslations('Plans')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('mine')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Mine />
      </Suspense>
    </main>
  )
}

async function Mine() {
  const [locale, user, workouts] = await Promise.all([getLocale() as Promise<Locale>, getCurrentUser(), listPublicWorkouts()])
  const [logs, plans] = user ? await Promise.all([listDayLogs(), listUserPlans()]) : [[], []]
  const owner = user?.id ?? GUEST
  return <MyPlan key={owner} owner={owner} logs={logs} plans={plans} workouts={workouts.map((workout) => toPlanWorkout(workout, locale))} />
}
