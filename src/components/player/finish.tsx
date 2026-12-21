'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useState } from 'react'
import { MuscleMap } from '@/components/muscle-map'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { PublicExercise } from '@/lib/content/types'
import type { Muscle } from '@/lib/import/types'
import { uploadLogs } from '@/lib/logs/actions'
import { buildLog } from '@/lib/logs/build'
import { logsOf, saveLocal } from '@/lib/logs/store'
import { SYNCED_EVENT, syncNow } from '@/lib/logs/sync'
import { GUEST } from '@/lib/logs/types'
import { DEFAULT_WEIGHT_KG } from '@/lib/player/kcal'
import { summary, type PlayerState } from '@/lib/player/machine'
import { formatClock } from './format'
import type { PlayerWorkout } from './player'

type Props = { workout: PlayerWorkout; exercises: PublicExercise[]; player: PlayerState; logId: string; owner: string; weightKg: number | null }

const union = (lists: Muscle[][]) => [...new Set(lists.flat())]

type Saved = 'saving' | 'synced' | 'local' | 'guest' | 'failed'
const messages = {
  saving: 'saving',
  synced: 'savedSynced',
  local: 'savedLocal',
  guest: 'savedGuest',
  failed: 'saveFailed',
} as const

/** Saves the workout on the phone first, then sends it to the account when there is one. */
function useSaved({ workout, exercises, player, logId, owner, weightKg }: Props): Saved {
  const [saved, setSaved] = useState<Saved>('saving')
  const log = useMemo(() => buildLog({ workout, player, logId, weightKg: weightKg ?? undefined }), [workout, player, logId, weightKg])

  useEffect(() => {
    let live = true
    const report = (next: Saved) => {
      if (live) setSaved(next)
    }
    const check = async () => {
      const mine = (await logsOf(owner).catch(() => [])).find((item) => item.id === log.id)
      if (mine?.synced) report('synced')
    }
    void (async () => {
      try {
        const muscles = log.exercises
          .filter((item) => !item.skipped)
          .map(({ position }) => ({ main: exercises[position].primary_muscles, helpers: exercises[position].secondary_muscles }))
        await saveLocal({ ...log, owner, synced: false, muscles })
      } catch {
        // No storage on this phone: send it straight to the account, if there is one.
        const sent = owner === GUEST ? null : await uploadLogs([log], owner).catch(() => null)
        report(sent?.stored.includes(log.id) ? 'synced' : 'failed')
        return
      }
      report(owner === GUEST ? 'guest' : 'local')
      if (owner !== GUEST) {
        await syncNow(owner)
        await check()
      }
    })()
    const online = () => {
      if (owner !== GUEST) void syncNow(owner)
    }
    window.addEventListener(SYNCED_EVENT, check)
    window.addEventListener('online', online)
    return () => {
      live = false
      window.removeEventListener(SYNCED_EVENT, check)
      window.removeEventListener('online', online)
    }
  }, [log, owner, exercises])

  return saved
}

export function Finish(props: Props) {
  const { exercises, player, weightKg } = props
  const saved = useSaved(props)
  const t = useTranslations('Player')
  const format = useFormat()
  const result = summary(player, weightKg ?? undefined)
  const done = result.exercises.filter((exercise) => !exercise.skipped)
  const trained = done.map((exercise) => exercises[exercise.position])

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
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
      <p className="text-sm text-muted-foreground">
        {t('weightNote', { weight: format.number(weightKg ?? DEFAULT_WEIGHT_KG) })}{' '}
        {weightKg === null && (
          <Link href="/progress/body" className="text-primary underline underline-offset-4">
            {t('addWeight')}
          </Link>
        )}
      </p>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('trained')}</h2>
        <MuscleMap
          main={union(trained.map((exercise) => exercise.primary_muscles))}
          helpers={union(trained.map((exercise) => exercise.secondary_muscles))}
          className="mx-auto w-full max-w-xs"
        />
      </section>
      <p role="status" data-testid="save-status" className="rounded-xl border p-3">
        {t(messages[saved])}{' '}
        {saved === 'guest' && (
          <Link href="/sign-up?next=/history" className="text-primary underline underline-offset-4">
            {t('signUp')}
          </Link>
        )}
      </p>
      <Link
        href="/history"
        className="mt-auto flex h-12 items-center justify-center rounded-xl border text-base hover:bg-muted"
      >
        {t('seeHistory')}
      </Link>
      <Link
        href="/workouts"
        className="flex h-14 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground hover:bg-primary/90"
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
