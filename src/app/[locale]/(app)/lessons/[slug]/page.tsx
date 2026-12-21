import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { ExerciseLink } from '@/components/exercise-link'
import { FrameLoop } from '@/components/frame-loop'
import { LessonBody } from '@/components/lesson-body'
import { ListSkeleton } from '@/components/list-skeleton'
import { MuscleMap } from '@/components/muscle-map'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { getPublicExerciseById } from '@/lib/content/queries'
import { artUrl } from '@/lib/exercises/art'
import { listPublicLessons } from '@/lib/lessons/queries'
import { getSettings } from '@/lib/settings/queries'
import { titleFrom } from '@/i18n/title'

export async function generateMetadata({ params }: PageProps<'/[locale]/lessons/[slug]'>) {
  const slug = decodeURIComponent((await params).slug)
  return titleFrom((await listPublicLessons()).find((lesson) => lesson.slug === slug)?.texts)
}

export default function LessonPage({ params }: PageProps<'/[locale]/lessons/[slug]'>) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <Suspense fallback={<ListSkeleton />}>
        <Lesson params={params} />
      </Suspense>
    </main>
  )
}

async function Lesson({ params }: Pick<PageProps<'/[locale]/lessons/[slug]'>, 'params'>) {
  const [{ slug }, { flags }, locale, t] = await Promise.all([
    params,
    getSettings(),
    getLocale() as Promise<Locale>,
    getTranslations('Library'),
  ])
  const lesson = flags.lessons ? (await listPublicLessons()).find((item) => item.slug === decodeURIComponent(slug)) : undefined
  if (!lesson) notFound()
  const text = pickText(lesson.texts, locale)
  // Null as well when the exercise was taken offline since: the words still stand.
  const exercise = lesson.exercise_id ? await getPublicExerciseById(lesson.exercise_id) : null
  const name = exercise && (pickText(exercise.texts, locale)?.name ?? exercise.slug)
  const own = lesson.main_muscles.length > 0
  const main = own ? lesson.main_muscles : (exercise?.primary_muscles ?? [])
  const helpers = own ? lesson.helper_muscles : (exercise?.secondary_muscles ?? [])

  return (
    <>
      <h1 className="text-3xl font-bold">{text?.title ?? lesson.slug}</h1>
      {exercise && (
        <FrameLoop
          frames={exercise.art_frames.map((frame) => artUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', exercise.art_source, frame))}
          tempo={exercise.tempo}
          alt={name ?? ''}
        />
      )}
      <LessonBody body={text?.body ?? ''} />
      {main.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('musclesWorked')}</h2>
          <MuscleMap main={main} helpers={helpers} className="mx-auto w-full max-w-xs" />
        </section>
      )}
      {exercise && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t('steps')}</h2>
          <ExerciseLink exercise={exercise} locale={locale} />
        </section>
      )}
    </>
  )
}
