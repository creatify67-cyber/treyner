'use client'

import { Flame } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useMemo } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicPlan } from '@/lib/content/types'
import { currentPlan, planStatus, restDays, week } from '@/lib/plans/schedule'
import type { UserPlan } from '@/lib/plans/types'
import { useFollowing } from '@/lib/plans/use-following'
import type { PlanWorkout } from '@/lib/plans/workout-info'
import { streaks, type DayLog } from '@/lib/progress/stats'
import { InstallCard } from '@/components/install'
import { PlanCard } from './plan-card'
import { WeekStrip } from './week-strip'

type Props = {
  owner: string
  logs: DayLog[]
  plans: UserPlan[]
  workouts: PlanWorkout[]
  /** Offered to people without a challenge. */
  featured: Pick<PublicPlan, 'id' | 'slug' | 'texts'> | null
}

export function HomeView({ owner, logs: accountLogs, plans: accountPlans, workouts, featured }: Props) {
  const t = useTranslations('Home')
  const progress = useTranslations('Progress')
  const locale = useLocale() as Locale
  const format = useFormat()
  const byId = useMemo(() => new Map(workouts.map((workout) => [workout.id, workout])), [workouts])
  const following = useFollowing(owner, { logs: accountLogs, plans: accountPlans })
  if (!following) return <ListSkeleton />

  const { today, logs, plans } = following
  const plan = currentPlan(plans, 'plan', today)
  const challenge = currentPlan(plans, 'challenge', today)
  const { current } = streaks(logs.map((log) => log.localDate), today, restDays(plans))

  return (
    <div className="flex flex-col gap-6">
      <Link href="/progress" className="flex min-h-11 items-center gap-2 self-start text-lg font-semibold">
        <Flame aria-hidden className="size-5 text-primary" />
        {format.number(current)} {progress('streak', { count: current })}
      </Link>
      <WeekStrip days={week(plans, logs, today)} today={today} />

      {plan ? (
        <PlanCard kind="plan" title={pickText(plan.titles, locale) ?? null} status={planStatus(plan, logs, today)} workouts={byId} />
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
          <h2 className="text-lg font-semibold">{t('noPlanTitle')}</h2>
          <p>{t('noPlanText')}</p>
          <Link
            href="/start"
            className="flex h-12 items-center justify-center rounded-xl bg-primary text-base font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t('makePlan')}
          </Link>
        </section>
      )}

      {challenge ? (
        <PlanCard kind="challenge" title={pickText(challenge.titles, locale) ?? null} status={planStatus(challenge, logs, today)} workouts={byId} />
      ) : (
        featured && (
          <section className="flex flex-col gap-2 rounded-2xl border bg-card p-4">
            <h2 className="text-lg font-semibold">{t('promo')}</h2>
            <p className="text-muted-foreground">{pickText(featured.texts, locale)?.description}</p>
            <Link href={`/plans/${featured.slug}`} className="flex min-h-11 items-center self-start text-lg font-semibold text-primary underline underline-offset-4">
              {pickText(featured.texts, locale)?.title ?? featured.slug}
            </Link>
          </section>
        )
      )}
      {logs.length > 0 && <InstallCard />}
      <Link href="/plans" className="flex min-h-11 items-center self-start text-primary underline underline-offset-4">
        {t('all')}
      </Link>
    </div>
  )
}
