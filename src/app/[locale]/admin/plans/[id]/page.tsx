import { notFound } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { PlanEditor } from '@/components/admin/plan-editor'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { getPlan } from '@/lib/plans/admin-queries'
import { listAdminWorkouts } from '@/lib/workouts/queries'

export const instant = false

export default async function PlanPage({ params }: PageProps<'/[locale]/admin/plans/[id]'>) {
  await requireRole(['editor', 'admin'])
  const [{ id }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  const [plan, workouts] = await Promise.all([getPlan(id), listAdminWorkouts(locale)])
  if (!plan) notFound()

  const title = plan.translations[locale]?.title ?? plan.translations.en?.title ?? plan.slug
  // A new editor per plan, so nothing chosen for one can end up in another.
  return <PlanEditor key={plan.id} plan={plan} workouts={workouts} title={title} />
}
