import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Thumbnail } from '@/components/admin/thumbnail'
import { minutesOf } from '@/components/workout-card'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { planStatus } from '@/lib/plans/schedule'
import type { PlanKind } from '@/lib/plans/types'
import type { PlanWorkout } from '@/lib/plans/workout-info'

type Props = {
  kind: PlanKind
  /** The challenge's own name; a plan made from answers has none. */
  title: string | null
  status: ReturnType<typeof planStatus>
  workouts: ReadonlyMap<string, PlanWorkout>
}

const linkStyle = 'text-primary underline underline-offset-4'
const primary =
  'flex h-12 items-center justify-center rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground hover:bg-primary/90'

/** Today in one plan or challenge. */
export function PlanCard({ kind, title, status, workouts }: Props) {
  const t = useTranslations('Home')
  const heading = useId()
  const training = status.states.filter((state) => state !== 'rest').length

  return (
    <section aria-labelledby={heading} className="flex flex-col gap-4 rounded-2xl border bg-card p-4">
      <div className="flex items-baseline justify-between gap-3">
        <div className="min-w-0">
          <h2 id={heading} className="text-lg font-semibold">
            {t(kind === 'plan' ? 'yourPlan' : 'yourChallenge')}
          </h2>
          {title && <p className="text-muted-foreground">{title}</p>}
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">{t('dayOf', { day: status.day, length: status.length })}</p>
      </div>
      <Today kind={kind} status={status} workouts={workouts} training={training} />
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-primary" style={{ width: `${training === 0 ? 0 : (status.doneCount / training) * 100}%` }} />
      </div>
      <Link href="/my-plan" className={`${linkStyle} flex min-h-11 items-center self-start`}>
        {t('whole')}
      </Link>
    </section>
  )
}

function Today({ kind, status, workouts, training }: Pick<Props, 'kind' | 'status' | 'workouts'> & { training: number }) {
  const t = useTranslations('Home')
  const library = useTranslations('Library')
  const levels = useTranslations('Level')
  const format = useFormat()

  if (status.over) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-lg">{t('over', { done: status.doneCount, total: training })}</p>
        <Link href={kind === 'plan' ? '/start' : '/plans'} className={primary}>
          {t(kind === 'plan' ? 'newPlan' : 'newChallenge')}
        </Link>
      </div>
    )
  }

  const after = status.next && workouts.get(status.next.workoutId)
  const next = after && (
    <p className="text-sm text-muted-foreground">{t('next', { title: after.title, day: format.day(status.next!.date, 'long') })}</p>
  )
  if (status.workoutId === null) {
    return (
      <div>
        <p className="text-2xl font-bold">{t('restTitle')}</p>
        {next}
      </div>
    )
  }

  const workout = workouts.get(status.workoutId)
  if (status.doneToday) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold">{t('doneToday')}</p>
        {next}
        {workout && (
          <Link href={`/workouts/${workout.slug}/play`} className={`${linkStyle} flex min-h-11 items-center self-start`}>
            {t('again')}
          </Link>
        )}
      </div>
    )
  }
  if (!workout) {
    return (
      <div className="flex flex-col gap-3">
        <p>{t('unavailable')}</p>
        <Link href="/workouts" className={primary}>
          {t('chooseAnother')}
        </Link>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Link href={`/workouts/${workout.slug}`} className="flex items-center gap-3 rounded-xl hover:bg-muted">
        <Thumbnail source={workout.cover?.source ?? null} frames={workout.cover ? [workout.cover.frame] : []} />
        <span className="flex min-w-0 flex-col">
          <span className="text-xl font-bold">{workout.title}</span>
          <span className="text-sm text-muted-foreground">
            {library('minutes', { minutes: minutesOf(workout.duration_seconds) })} · {levels(workout.level)}
          </span>
        </span>
      </Link>
      <Link href={`/workouts/${workout.slug}/play`} className={primary}>
        {t('start')}
      </Link>
    </div>
  )
}
