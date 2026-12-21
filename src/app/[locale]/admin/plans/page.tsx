import { getLocale, getTranslations } from 'next-intl/server'
import { StatusBadge } from '@/components/admin/status-badge'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { listAdminPlans } from '@/lib/plans/admin-queries'

export const instant = false

export default async function PlansPage() {
  await requireRole(['editor', 'admin'])
  const [t, kinds, levels, locale] = await Promise.all([
    getTranslations('Admin'),
    getTranslations('PlanKind'),
    getTranslations('Level'),
    getLocale(),
  ])
  const rows = await listAdminPlans(locale as Locale)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t('plans')}</h1>
        <Link
          href="/admin/plans/new"
          className="flex h-11 items-center rounded-lg bg-primary px-4 text-primary-foreground hover:bg-primary/90"
        >
          {t('newPlan')}
        </Link>
      </div>
      <p className="text-muted-foreground">{t('planCount', { count: rows.length })}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-3xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('title')}</th>
                <th className="py-2 pr-4 font-medium">{t('kind')}</th>
                <th className="py-2 pr-4 font-medium">{t('level')}</th>
                <th className="py-2 pr-4 font-medium">{t('days')}</th>
                <th className="py-2 pr-4 font-medium">{t('featured')}</th>
                <th className="py-2 font-medium">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="py-2 pr-4">
                    <Link href={`/admin/plans/${row.id}`} prefetch={false} className="hover:underline">
                      <span className="block font-medium">{row.title ?? t('noTitle')}</span>
                      <span className="block text-sm text-muted-foreground">{row.slug}</span>
                    </Link>
                  </td>
                  <td className="py-2 pr-4">{kinds(row.kind)}</td>
                  <td className="py-2 pr-4">{levels(row.level)}</td>
                  <td className="py-2 pr-4">{row.day_count}</td>
                  <td className="py-2 pr-4">{row.featured && t('featured')}</td>
                  <td className="py-2">
                    <StatusBadge status={row.status} testId="plan-status" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
