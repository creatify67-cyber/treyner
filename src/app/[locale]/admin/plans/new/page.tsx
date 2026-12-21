import { getTranslations } from 'next-intl/server'
import { NewPlanForm } from '@/components/admin/new-plan-form'
import { Link } from '@/i18n/navigation'
import { requireRole } from '@/lib/auth/require-role'

export const instant = false

export default async function NewPlanPage() {
  await requireRole(['editor', 'admin'])
  const t = await getTranslations('Admin')
  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/plans" className="self-start text-primary underline underline-offset-4">
        {t('plans')}
      </Link>
      <h1 className="text-3xl font-bold">{t('newPlan')}</h1>
      <NewPlanForm />
    </div>
  )
}
