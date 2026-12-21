import { getLocale, getTranslations } from 'next-intl/server'
import { StatusBadge } from '@/components/admin/status-badge'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { requireRole } from '@/lib/auth/require-role'
import { listAdminLessons } from '@/lib/lessons/queries'
import { getSettings } from '@/lib/settings/queries'

export const instant = false

export default async function LessonsPage() {
  await requireRole(['editor', 'admin'])
  const [t, admin, locale, { flags }] = await Promise.all([
    getTranslations('Lessons'),
    getTranslations('Admin'),
    getLocale() as Promise<Locale>,
    getSettings(),
  ])
  const rows = await listAdminLessons(locale)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <Link
          href="/admin/lessons/new"
          className="flex h-11 items-center rounded-lg bg-primary px-4 text-primary-foreground hover:bg-primary/90"
        >
          {t('new')}
        </Link>
      </div>
      {!flags.lessons && <p className="rounded-lg border bg-muted p-3">{t('off')}</p>}
      <p className="text-muted-foreground">{t('count', { count: rows.length })}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{t('position')}</th>
                <th className="py-2 pr-4 font-medium">{admin('title')}</th>
                <th className="py-2 font-medium">{admin('status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="py-3 pr-4 tabular-nums">{row.position}</td>
                  <td className="py-3 pr-4">
                    <Link href={`/admin/lessons/${row.id}`} prefetch={false} className="hover:underline">
                      <span className="block font-medium">{row.title ?? admin('noTitle')}</span>
                      <span className="block text-sm text-muted-foreground">{row.slug}</span>
                    </Link>
                  </td>
                  <td className="py-3">
                    <StatusBadge status={row.status} testId="lesson-status" />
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
