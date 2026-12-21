'use client'

import { useFormatter, useTranslations } from 'next-intl'
import { MuscleMap } from '@/components/muscle-map'
import { Link } from '@/i18n/navigation'
import type { PublicExercise } from '@/lib/content/types'
import type { Muscle } from '@/lib/import/types'
import { summary, type PlayerState } from '@/lib/player/machine'
import { formatClock } from './format'
import type { PlayerWorkout } from './player'

type Props = { workout: PlayerWorkout; exercises: PublicExercise[]; player: PlayerState; logId: string; owner: string }

const union = (lists: Muscle[][]) => [...new Set(lists.flat())]

export function Finish({ exercises, player }: Props) {
  const t = useTranslations('Player')
  const format = useFormatter()
  const result = summary(player)
  const done = result.exercises.filter((exercise) => !exercise.skipped)
  const trained = done.map((exercise) => exercises[exercise.position])

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('finished')}</h1>
      <dl className="grid grid-cols-3 gap-3 text-center">
        <Stat label={t('time')} testId="total-time" value={formatClock(result.durationSeconds)} />
        <Stat
          label={t('calories')}
          testId="total-kcal"
          value={t('kcal', { kcal: format.number(result.kcal, { maximumFractionDigits: 1 }) })}
        />
        <Stat label={t('exercisesDone')} testId="exercises-done" value={t('doneOf', { done: done.length, total: exercises.length })} />
      </dl>
      <p className="text-sm text-muted-foreground">{t('weightNote')}</p>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('trained')}</h2>
        <MuscleMap
          main={union(trained.map((exercise) => exercise.primary_muscles))}
          helpers={union(trained.map((exercise) => exercise.secondary_muscles))}
          className="mx-auto w-full max-w-xs"
        />
      </section>
      <Link
        href="/workouts"
        className="mt-auto flex h-14 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground hover:bg-primary/90"
      >
        {t('backToWorkouts')}
      </Link>
    </main>
  )
}

function Stat({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div className="flex flex-col-reverse gap-1 rounded-xl border p-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd data-testid={testId} className="text-xl font-bold tabular-nums">
        {value}
      </dd>
    </div>
  )
}
