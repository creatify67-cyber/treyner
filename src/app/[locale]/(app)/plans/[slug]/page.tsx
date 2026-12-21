import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { FollowPlan } from '@/components/plans/follow-plan'
import { PublicCalendar } from '@/components/plans/public-calendar'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { pickText } from '@/lib/content/filters'
import { getPublicPlan, listPublicWorkouts } from '@/lib/content/queries'
import { GUEST } from '@/lib/logs/types'
import { listUserPlans } from '@/lib/plans/user-queries'
import { toPlanWorkout } from '@/lib/plans/workout-info'
import { getSettings } from '@/lib/settings/queries'
import { titleFrom } from '@/i18n/title'

export async function generateMetadata({ params }: PageProps<'/[locale]/plans/[slug]'>) {
  const slug = decodeURIComponent((await params).slug)
  return titleFrom((await getPublicPlan(slug))?.texts)
}

export default function PlanPage({ params }: PageProps<'/[locale]/plans/[slug]'>) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<ListSkeleton />}>
        <Plan params={params} />
      </Suspense>
    </main>
  )
}

async function Plan({ params }: Pick<PageProps<'/[locale]/plans/[slug]'>, 'params'>) {
  const [{ slug }, locale, t, levels] = await Promise.all([
    params,
    getLocale() as Promise<Locale>,
    getTranslations('Plans'),
    getTranslations('Level'),
  ])
  const [plan, workouts, user, { flags }] = await Promise.all([
    getPublicPlan(decodeURIComponent(slug)),
    listPublicWorkouts(),
    getCurrentUser(),
    getSettings(),
  ])
  // People already in a challenge go on with it under My plan.
  if (!plan || (plan.kind === 'challenge' && !flags.challenges)) notFound()
  const text = pickText(plan.texts, locale)
  const owner = user?.id ?? GUEST
  const used = new Set(plan.days)

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{text?.title ?? plan.slug}</h1>
        <p className="text-muted-foreground">
          <span>{t('about', { days: plan.days.length, workouts: plan.days.filter((day) => day !== null).length })}</span> · {levels(plan.level)}
        </p>
        {text?.description && <p>{text.description}</p>}
      </div>
      <FollowPlan key={owner} owner={owner} plan={plan} plans={user ? await listUserPlans() : []} />
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('calendar')}</h2>
        <PublicCalendar
          days={plan.days}
          workouts={workouts.filter((workout) => used.has(workout.id)).map((workout) => toPlanWorkout(workout, locale))}
        />
      </section>
    </>
  )
}
