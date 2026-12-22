import { useTranslations } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { ExerciseLink } from '@/components/exercise-link'
import { LibraryTabs } from '@/components/library-tabs'
import { ListSkeleton } from '@/components/list-skeleton'
import { MuscleExplorer } from '@/components/muscle-explorer'
import { Button } from '@/components/ui/button'
import { WorkoutCard } from '@/components/workout-card'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { exerciseFilters, filterExercises, workoutsForMuscle } from '@/lib/content/filters'
import { listPublicExercises, listPublicWorkouts } from '@/lib/content/queries'
import { muscles } from '@/lib/import/types'
import { textParams } from '@/lib/search-params'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Library.exercises')

export default function ExercisesPage({ searchParams }: PageProps<'/[locale]/exercises'>) {
  const t = useTranslations('Library')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <LibraryTabs current="exercises" />
      <h1 className="text-3xl font-bold">{t('exercises')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Explorer searchParams={searchParams} />
      </Suspense>
    </main>
  )
}

async function Explorer({ searchParams }: Pick<PageProps<'/[locale]/exercises'>, 'searchParams'>) {
  const [params, locale, t, names] = await Promise.all([
    searchParams,
    getLocale() as Promise<Locale>,
    getTranslations('Library'),
    getTranslations('Muscle'),
  ])
  const filters = exerciseFilters(textParams(params))
  const { muscle } = filters
  const [all, workouts] = await Promise.all([listPublicExercises(), muscle ? listPublicWorkouts() : []])
  const shown = filterExercises(all, filters)
  const trained = muscle ? workoutsForMuscle(workouts, muscle) : []

  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('pickMuscle')}</h2>
        <p className="text-muted-foreground">{t('pickMuscleHint')}</p>
        <MuscleExplorer chosen={muscle ?? null} />
        <ul className="flex flex-wrap gap-2">
          {muscles.map((item) => (
            <li key={item}>
              <Link
                href={{ pathname: '/exercises', query: { muscle: item } }}
                scroll={false}
                aria-current={item === muscle ? 'page' : undefined}
                className="flex min-h-11 items-center rounded-full border px-4 hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
              >
                {names(item)}
              </Link>
            </li>
          ))}
          {muscle && (
            <li>
              <Link href="/exercises" scroll={false} className="flex min-h-11 items-center px-4 text-primary underline underline-offset-4">
                {t('allMuscles')}
              </Link>
            </li>
          )}
        </ul>
      </section>

      <form role="search" className="flex gap-2">
        {muscle && <input type="hidden" name="muscle" value={muscle} />}
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-muted-foreground">
          {t('search')}
          <input
            type="search"
            name="q"
            defaultValue={filters.q}
            maxLength={100}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground"
          />
        </label>
        <Button type="submit" className="h-11 self-end px-4 text-base">
          {t('show')}
        </Button>
      </form>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{muscle ? t('exercisesFor', { muscle: names(muscle) }) : t('exercises')}</h2>
        <p role="status" className="text-muted-foreground">
          {t('exerciseCount', { count: shown.length })}
        </p>
        {all.length === 0 ? (
          <p>{t('noExercises')}</p>
        ) : shown.length === 0 ? (
          <p>{t('noMatch')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {shown.map((exercise) => (
              <li key={exercise.id}>
                <ExerciseLink exercise={exercise} locale={locale} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {muscle && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('workoutsFor', { muscle: names(muscle) })}</h2>
          {trained.length === 0 ? (
            <p className="text-muted-foreground">{t('workoutCount', { count: 0 })}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {trained.map((workout) => (
                <li key={workout.id}>
                  <WorkoutCard workout={workout} locale={locale} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  )
}
