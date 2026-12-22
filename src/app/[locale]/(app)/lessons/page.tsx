import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { LessonLinks } from '@/components/lesson-links'
import { LibraryTabs } from '@/components/library-tabs'
import { ListSkeleton } from '@/components/list-skeleton'
import type { Locale } from '@/i18n/routing'
import { listPublicLessons } from '@/lib/lessons/queries'
import { getSettings } from '@/lib/settings/queries'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Lessons.title')

export default async function LessonsPage() {
  const [{ flags }, t] = await Promise.all([getSettings(), getTranslations('Lessons')])
  if (!flags.lessons) notFound()
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <LibraryTabs current="lessons" />
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Lessons />
      </Suspense>
    </main>
  )
}

async function Lessons() {
  const [lessons, locale, t] = await Promise.all([listPublicLessons(), getLocale() as Promise<Locale>, getTranslations('Lessons')])
  return lessons.length === 0 ? <p>{t('none')}</p> : <LessonLinks lessons={lessons} locale={locale} />
}
