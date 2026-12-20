import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { ExerciseEditor } from '@/components/admin/exercise-editor'
import { requireRole } from '@/lib/auth/require-role'
import { getExercise } from '@/lib/exercises/queries'
import { textParams } from '@/lib/search-params'

export const instant = false

export default async function ExercisePage({ params, searchParams }: PageProps<'/[locale]/admin/exercises/[id]'>) {
  await requireRole(['editor', 'admin'])
  const [{ id }, query, locale] = await Promise.all([params, searchParams, getLocale()])
  const exercise = await getExercise(id)
  if (!exercise) notFound()

  const { uz, ru, en } = exercise.translations
  const name = { uz, ru, en }[locale]?.name ?? en?.name ?? exercise.slug

  return (
    <ExerciseEditor
      // A new component per exercise, so nothing typed for one can end up in another.
      key={exercise.id}
      exercise={exercise}
      name={name}
      firstTab={textParams(query).tab}
      supabaseUrl={process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}
    />
  )
}
