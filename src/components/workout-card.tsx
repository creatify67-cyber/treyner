import { useTranslations } from 'next-intl'
import { Thumbnail } from '@/components/admin/thumbnail'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicWorkout } from '@/lib/content/types'

export const minutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60))

export function WorkoutCard({ workout, locale }: { workout: PublicWorkout; locale: Locale }) {
  const t = useTranslations('Library')
  const levels = useTranslations('Level')
  const text = pickText(workout.texts, locale)

  return (
    <Link
      href={`/workouts/${workout.slug}`}
      className="flex items-center gap-3 rounded-xl border bg-card p-2 hover:bg-muted"
    >
      <Thumbnail source={workout.cover?.source ?? null} frames={workout.cover ? [workout.cover.frame] : []} />
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold">{text?.title ?? workout.slug}</span>
        <span className="text-sm text-muted-foreground">
          {t('minutes', { minutes: minutesOf(workout.duration_seconds) })} · {levels(workout.level)} ·{' '}
          {t('exerciseCount', { count: workout.items.length })}
        </span>
      </span>
    </Link>
  )
}
