import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { LessonEditor } from '@/components/admin/lesson-editor'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { getLesson } from '@/lib/lessons/queries'

export const instant = false

export default async function LessonEditorPage({ params }: PageProps<'/[locale]/admin/lessons/[id]'>) {
  await requireRole(['editor', 'admin'])
  const [{ id }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  const lesson = await getLesson(id, locale)
  if (!lesson) notFound()

  const title = lesson.translations[locale]?.title ?? lesson.translations.en?.title ?? lesson.slug
  // A new editor per lesson, so nothing typed for one can end up in another.
  return <LessonEditor key={lesson.id} lesson={lesson} title={title} />
}
