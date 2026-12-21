import { getLocale } from 'next-intl/server'
import { Suspense } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { Onboarding } from '@/components/onboarding/onboarding'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listBody } from '@/lib/body/queries'
import { listPublicWorkouts } from '@/lib/content/queries'
import { GUEST } from '@/lib/logs/types'
import { getAnswers, listUserPlans } from '@/lib/plans/user-queries'
import { toPlanWorkout } from '@/lib/plans/workout-info'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Home.makePlan')

// Its own route group: no navigation bar while answering.
export default function StartPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pt-4">
      <Suspense fallback={<ListSkeleton />}>
        <Start />
      </Suspense>
    </main>
  )
}

async function Start() {
  const [locale, user, workouts] = await Promise.all([getLocale() as Promise<Locale>, getCurrentUser(), listPublicWorkouts()])
  const [answers, plans, body] = user ? await Promise.all([getAnswers(), listUserPlans(), listBody()]) : [null, [], []]
  const owner = user?.id ?? GUEST
  return (
    <Onboarding
      key={owner}
      owner={owner}
      answers={answers}
      plans={plans}
      body={body}
      workouts={workouts.map((workout) => toPlanWorkout(workout, locale))}
    />
  )
}
