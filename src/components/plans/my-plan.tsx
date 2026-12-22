'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { resumePlan, stopPlan } from '@/lib/plans/follow'
import { currentPlan, planStatus } from '@/lib/plans/schedule'
import { planKinds, type UserPlan } from '@/lib/plans/types'
import { useFollowing } from '@/lib/plans/use-following'
import type { PlanWorkout } from '@/lib/plans/workout-info'
import type { DayLog } from '@/lib/progress/stats'
import { PlanCalendar } from './plan-calendar'

type Props = { owner: string; logs: DayLog[]; plans: UserPlan[]; workouts: PlanWorkout[] }

/** The plan and the challenge a person follows, day by day. */
export function MyPlan({ owner, logs: accountLogs, plans: accountPlans, workouts }: Props) {
  const t = useTranslations('Plans')
  const home = useTranslations('Home')
  const body = useTranslations('Body')
  const locale = useLocale() as Locale
  const byId = useMemo(() => new Map(workouts.map((workout) => [workout.id, workout])), [workouts])
  const following = useFollowing(owner, { logs: accountLogs, plans: accountPlans })
  const [notice, setNotice] = useState<{ stopped: UserPlan } | 'failed' | null>(null)
  // Undo is for right after stopping, not for a later visit, when another plan may have begun.
  useEffect(() => () => setNotice(null), [])
  if (!following) return <ListSkeleton />

  const { today, logs, plans, reload } = following
  const current = planKinds.flatMap((kind) => currentPlan(plans, kind, today) ?? [])
  const act = async (work: Promise<boolean>, next: typeof notice) => {
    const done = await work
    await reload()
    setNotice(done ? next : 'failed')
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Always there, so its words are read out; while empty it takes back the gap below it. */}
      <div role="status" className={notice === null ? '-mb-8' : undefined}>
        {notice === 'failed' && <p className="text-destructive">{body('failed')}</p>}
        {notice !== null && notice !== 'failed' && (
          <p className="flex items-center justify-between gap-3 rounded-xl border bg-muted py-1 pr-1 pl-3">
            {t('stopped')}
            <Button
              type="button"
              variant="ghost"
              className="h-11 px-4 text-base text-primary"
              onClick={() => act(resumePlan(owner, plans.find((plan) => plan.id === notice.stopped.id) ?? notice.stopped), null)}
            >
              {body('undo')}
            </Button>
          </p>
        )}
      </div>
      {current.length === 0 && (
        <div className="flex flex-col items-start">
          <p>{t('nothing')}</p>
          <Link href="/start" className="flex min-h-11 items-center text-primary underline underline-offset-4">
            {home('makePlan')}
          </Link>
          <Link href="/plans" className="flex min-h-11 items-center text-primary underline underline-offset-4">
            {home('all')}
          </Link>
        </div>
      )}
      {current.map((plan) => {
        const status = planStatus(plan, logs, today)
        const training = status.states.filter((state) => state !== 'rest').length
        return (
          <section key={plan.id} className="flex flex-col gap-4">
            <div>
              <h2 className="text-xl font-semibold">
                {pickText(plan.titles, locale) ?? home(plan.kind === 'plan' ? 'yourPlan' : 'yourChallenge')}
              </h2>
              <p className="text-muted-foreground">
                {home('dayOf', { day: status.day, length: status.length })} · {t('progress', { done: status.doneCount, total: training })}
              </p>
            </div>
            <PlanCalendar days={plan.days} workouts={byId} followed={{ startDate: plan.startDate, states: status.states, day: status.day }} />
            <Button
              type="button"
              variant="outline"
              className="h-12 text-base"
              onClick={() => act(stopPlan(owner, plans, plan.kind, today), { stopped: plan })}
            >
              {t('stop')}
            </Button>
          </section>
        )
      })}
    </div>
  )
}
