import { useTranslations } from 'next-intl'
import { FrameLoop } from '@/components/frame-loop'
import { MuscleMap } from '@/components/muscle-map'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicExercise } from '@/lib/content/types'
import { artUrl } from '@/lib/exercises/art'

type Props = { exercise: PublicExercise; locale: Locale }

/** Everything a beginner needs to do an exercise right: the movement, the muscles, three cues, the mistake, breathing. */
export function LearnCard({ exercise, locale }: Props) {
  const t = useTranslations('Library')
  const text = pickText(exercise.texts, locale)
  const name = text?.name ?? exercise.slug
  const frames = exercise.art_frames.map((frame) =>
    artUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', exercise.art_source, frame),
  )
  const cues = text?.cues.filter(Boolean) ?? []
  const steps = text?.instructions.filter(Boolean) ?? []

  return (
    <div className="flex flex-col gap-6">
      <FrameLoop frames={frames} tempo={exercise.tempo} alt={name} />
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('musclesWorked')}</h2>
        <MuscleMap main={exercise.primary_muscles} helpers={exercise.secondary_muscles} className="mx-auto w-full max-w-xs" />
      </section>
      {cues.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('cues')}</h2>
          <ol className="flex list-decimal flex-col gap-1 pl-6 text-lg">
            {cues.map((cue, index) => (
              <li key={index}>{cue}</li>
            ))}
          </ol>
        </section>
      )}
      {text?.common_mistake && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('mistake')}</h2>
          <p>{text.common_mistake}</p>
        </section>
      )}
      {text?.breathing_cue && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('breathing')}</h2>
          <p>{text.breathing_cue}</p>
        </section>
      )}
      {steps.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('steps')}</h2>
          <ol className="flex list-decimal flex-col gap-1 pl-6">
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
