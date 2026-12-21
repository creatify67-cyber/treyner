import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { LearnCard } from '@/components/learn-card'
import { LessonLinks } from '@/components/lesson-links'
import { ListSkeleton } from '@/components/list-skeleton'
import { WorkoutCard } from '@/components/workout-card'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { getPublicExercise, listPublicWorkouts } from '@/lib/content/queries'
import { listPublicLessons } from '@/lib/lessons/queries'
import { getSettings } from '@/lib/settings/queries'
import { titleFrom } from '@/i18n/title'

export async function generateMetadata({ params }: PageProps<'/[locale]/exercises/[slug]'>) {
  const slug = decodeURIComponent((await params).slug)
  return titleFrom((await getPublicExercise(slug))?.texts)
}

export default function ExercisePage({ params }: PageProps<'/[locale]/exercises/[slug]'>) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<ListSkeleton />}>
        <Exercise params={params} />
      </Suspense>
    </main>
  )
}

async function Exercise({ params }: Pick<PageProps<'/[locale]/exercises/[slug]'>, 'params'>) {
  const [{ slug }, locale, t, { flags }] = await Promise.all([params, getLocale() as Promise<Locale>, getTranslations('Library'), getSettings()])
  const [exercise, workouts, lessons] = await Promise.all([
    getPublicExercise(decodeURIComponent(slug)),
    listPublicWorkouts(),
    flags.lessons ? listPublicLessons() : [],
  ])
  if (!exercise) notFound()
  const about = lessons.filter((lesson) => lesson.exercise_id === exercise.id)
  const using = workouts.filter((workout) => workout.items.some((item) => item.exercise_id === exercise.id))

  return (
    <>
      <h1 className="text-3xl font-bold">{pickText(exercise.texts, locale)?.name ?? exercise.slug}</h1>
      <LearnCard exercise={exercise} locale={locale} />
      {about.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('readMore')}</h2>
          <LessonLinks lessons={about} locale={locale} />
        </section>
      )}
      {using.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('withThisExercise')}</h2>
          <ul className="flex flex-col gap-3">
            {using.map((workout) => (
              <li key={workout.id}>
                <WorkoutCard workout={workout} locale={locale} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
