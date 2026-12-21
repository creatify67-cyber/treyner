'use client'

import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import { newestWeight, mergeBody } from '@/lib/body/rules'
import { bodyOf } from '@/lib/body/store'
import type { BodyEntry } from '@/lib/body/types'
import { logsOf } from '@/lib/logs/store'
import { GUEST } from '@/lib/logs/types'
import { usePhone } from '@/lib/logs/use-phone'
import { muscleScores, type Trained } from '@/lib/progress/muscles'
import { streaks, totals, type DayLog } from '@/lib/progress/stats'
import { useToday } from '@/lib/progress/use-today'
import { ActivityCalendar } from './activity-calendar'
import { MuscleHeat } from './muscle-heat'

type Props = { owner: string; logs: DayLog[]; trained: Trained[]; body: BodyEntry[] }

/** The account's results together with workouts still only on this phone, counted with the phone's own day. */
export function ProgressView({ owner, logs: account, trained: accountTrained, body: accountBody }: Props) {
  const t = useTranslations('Progress')
  const history = useTranslations('History')
  const player = useTranslations('Player')
  const format = useFormat()
  const today = useToday()
  const { items: phone } = usePhone(owner, logsOf)
  const { items: phoneBody } = usePhone(owner, bodyOf)
  if (today === null || phone === null || phoneBody === null) return <ListSkeleton />

  const known = new Set(account.map((log) => log.id))
  const unsent = phone.filter((log) => !known.has(log.id))
  const logs: DayLog[] = [...account, ...unsent]
  const trained: Trained[] = [
    ...accountTrained,
    ...unsent.flatMap((log) => (log.muscles ?? []).map((muscles) => ({ logId: log.id, localDate: log.localDate, ...muscles }))),
  ]

  const weight = <WeightCard newest={newestWeight(mergeBody(accountBody, phoneBody))} />
  if (logs.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <div className="flex flex-col items-start gap-3">
          <p>{history('empty')}</p>
          <Link href="/workouts" className="text-primary underline underline-offset-4">
            {history('findWorkout')}
          </Link>
        </div>
        {weight}
      </div>
    )
  }

  const days = logs.map((log) => log.localDate)
  const { current, longest } = streaks(days, today)
  const sum = totals(logs)
  const minutes = Math.round(sum.seconds / 60)

  return (
    <div className="flex flex-col gap-8">
      {owner === GUEST && (
        <p className="rounded-xl border bg-muted p-3">
          {t('guest')}{' '}
          <Link href="/sign-up?next=/progress" className="text-primary underline underline-offset-4">
            {history('signUp')}
          </Link>
        </p>
      )}

      <section className="flex flex-col gap-4">
        <div>
          <p className="flex items-baseline gap-2">
            <span data-testid="current-streak" className="text-6xl font-bold">
              {format.number(current)}
            </span>
            <span className="text-xl font-semibold">{t('streak', { count: current })}</span>
          </p>
          <p data-testid="longest-streak" className="text-muted-foreground">
            {t('longest', { count: longest })}
          </p>
          {!days.includes(today) && <p className="mt-2">{t(current > 0 ? 'keepGoing' : 'startStreak')}</p>}
        </div>
        <dl className="flex flex-wrap gap-2 text-center">
          <Total testId="workouts" label={t('workouts')}>
            {format.number(sum.workouts)}
          </Total>
          <Total testId="time" label={t('time')}>
            {minutes < 60
              ? t('minutes', { minutes })
              : t('hours', { hours: format.number(Math.floor(minutes / 60)), minutes: minutes % 60 })}
          </Total>
          <Total testId="calories" label={t('calories')}>
            {player('kcal', { kcal: format.number(sum.kcal, { maximumFractionDigits: 0 }) })}
          </Total>
        </dl>
      </section>

      <ActivityCalendar logs={logs} today={today} />
      <MuscleHeat scores={muscleScores(trained, today)} />
      {weight}
      <Link href="/history" className="flex h-12 items-center justify-center rounded-xl border text-base hover:bg-muted">
        {t('allWorkouts')}
      </Link>
    </div>
  )
}

function Total({ testId, label, children }: { testId: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-auto flex-col-reverse justify-end gap-1 rounded-xl border px-2 py-3 whitespace-nowrap">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="text-base font-bold">
        {children}
      </dd>
    </div>
  )
}

function WeightCard({ newest }: { newest: BodyEntry | null }) {
  const t = useTranslations('Body')
  const format = useFormat()
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t('weightKg')}</h2>
      {newest ? (
        <div>
          <p data-testid="latest-weight" className="text-3xl font-bold">
            {t('kg', { value: format.number(newest.weightKg!) })}
          </p>
          <p className="text-sm text-muted-foreground">{format.day(newest.date, 'long')}</p>
        </div>
      ) : (
        <p>{t('intro')}</p>
      )}
      <Link href="/progress/body" className="flex h-12 items-center justify-center rounded-xl border text-base hover:bg-muted">
        {t('title')}
      </Link>
    </section>
  )
}
