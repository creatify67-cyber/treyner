import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { WorkoutEditor } from '@/components/admin/workout-editor'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { getSettings } from '@/lib/settings/queries'
import { getWorkout } from '@/lib/workouts/queries'

export const instant = false

export default async function WorkoutPage({ params }: PageProps<'/[locale]/admin/workouts/[id]'>) {
  await requireRole(['editor', 'admin'])
  const [{ id }, locale] = await Promise.all([params, getLocale()])
  const [workout, { defaultRestSeconds }] = await Promise.all([getWorkout(id, locale as Locale), getSettings()])
  if (!workout) notFound()

  const title = workout.translations[locale as Locale]?.title ?? workout.translations.en?.title ?? workout.slug
  // A new editor per workout, so nothing typed for one can end up in another.
  return <WorkoutEditor key={workout.id} workout={workout} title={title} defaultRest={defaultRestSeconds} />
}
