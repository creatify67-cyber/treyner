import { getTranslations } from 'next-intl/server'
import { NewWorkoutForm } from '@/components/admin/new-workout-form'
import { Link } from '@/i18n/navigation'
import { requireRole } from '@/lib/auth/require-role'

export const instant = false

export default async function NewWorkoutPage() {
  await requireRole(['editor', 'admin'])
  const t = await getTranslations('Admin')
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/workouts" className="self-start text-primary underline underline-offset-4">
        {t('workouts')}
      </Link>
      <h1 className="text-3xl font-bold">{t('newWorkout')}</h1>
      <NewWorkoutForm />
    </div>
  )
}
