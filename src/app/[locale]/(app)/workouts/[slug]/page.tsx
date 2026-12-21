import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { ExerciseLink } from '@/components/exercise-link'
import { ListSkeleton } from '@/components/list-skeleton'
import { MuscleMap } from '@/components/muscle-map'
import { minutesOf } from '@/components/workout-card'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { getPublicWorkout } from '@/lib/content/queries'
import { titleFrom } from '@/i18n/title'

export async function generateMetadata({ params }: PageProps<'/[locale]/workouts/[slug]'>) {
  const slug = decodeURIComponent((await params).slug)
  return titleFrom((await getPublicWorkout(slug))?.workout.texts)
}

export default function WorkoutPage({ params }: PageProps<'/[locale]/workouts/[slug]'>) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<ListSkeleton />}>
        <Workout params={params} />
      </Suspense>
    </main>
  )
}

async function Workout({ params }: Pick<PageProps<'/[locale]/workouts/[slug]'>, 'params'>) {
  const [{ slug }, locale, t, levels, goals] = await Promise.all([
    params,
    getLocale() as Promise<Locale>,
    getTranslations('Library'),
    getTranslations('Level'),
    getTranslations('Goal'),
  ])
  const found = await getPublicWorkout(decodeURIComponent(slug))
  if (!found) notFound()
  const { workout, exercises } = found
  const text = pickText(workout.texts, locale)

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold">{text?.title ?? workout.slug}</h1>
        <p className="text-muted-foreground">
          {t('about', { minutes: minutesOf(workout.duration_seconds) })} · {levels(workout.level)} · {goals(workout.goal)}
        </p>
        {text?.description && <p>{text.description}</p>}
      </div>
      <Link
        href={`/workouts/${workout.slug}/play`}
        className="flex h-14 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground hover:bg-primary/90"
      >
        {t('start')}
      </Link>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('musclesWorked')}</h2>
        <MuscleMap main={workout.primary_muscles} className="mx-auto w-full max-w-xs" />
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('exercises')}</h2>
        <ol className="flex flex-col gap-1">
          {workout.items.map((item, index) => (
            <li key={index}>
              <ExerciseLink exercise={exercises[index]} locale={locale}>
                {item.reps ? t('reps', { count: item.reps }) : t('seconds', { count: item.seconds ?? 0 })}
                {index < workout.items.length - 1 && item.rest_seconds > 0 && `, ${t('rest', { count: item.rest_seconds })}`}
              </ExerciseLink>
            </li>
          ))}
        </ol>
      </section>
    </>
  )
}
