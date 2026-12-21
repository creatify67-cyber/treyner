import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { Thumbnail } from '@/components/admin/thumbnail'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicExercise } from '@/lib/content/types'

type Props = { exercise: PublicExercise; locale: Locale; children?: ReactNode }

/** One exercise in a list: picture, name, then whatever the list adds (main muscles by default). */
export function ExerciseLink({ exercise, locale, children }: Props) {
  const names = useTranslations('Muscle')
  return (
    <Link href={`/exercises/${exercise.slug}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-muted">
      <Thumbnail source={exercise.art_source} frames={exercise.art_frames} />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{pickText(exercise.texts, locale)?.name ?? exercise.slug}</span>
        <span className="text-sm text-muted-foreground">
          {children ?? exercise.primary_muscles.map((muscle) => names(muscle)).join(', ')}
        </span>
      </span>
    </Link>
  )
}
