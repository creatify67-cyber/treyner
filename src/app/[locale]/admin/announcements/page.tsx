import { getLocale, getTranslations } from 'next-intl/server'
import { AnnouncementStateBadge } from '@/components/admin/announcement-state-badge'
import { NewAnnouncementButton } from '@/components/admin/new-announcement-button'
import { formatFor } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { listAdminAnnouncements } from '@/lib/announcements/queries'
import { requireRole } from '@/lib/auth/require-role'
import { tashkentDay, tashkentTime } from '@/lib/tashkent'

export const instant = false

export default async function AnnouncementsPage() {
  await requireRole(['editor', 'admin'])
  const [t, admin, locale] = await Promise.all([getTranslations('Announcements'), getTranslations('Admin'), getLocale() as Promise<Locale>])
  const rows = await listAdminAnnouncements(locale)
  const format = formatFor(locale)
  const moment = (value: string) => `${format.day(tashkentDay(value), 'long')}, ${tashkentTime(value)}`

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold">{t('title')}</h1>
        <NewAnnouncementButton />
      </div>
      <p className="max-w-2xl text-muted-foreground">{t('intro')}</p>
      <p className="text-muted-foreground">{t('count', { count: rows.length })}</p>
      {rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-3xl text-left">
            <thead className="border-b text-sm text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">{admin('title')}</th>
                <th className="py-2 pr-4 font-medium">{t('audience')}</th>
                <th className="py-2 pr-4 font-medium">{t('from')}</th>
                <th className="py-2 pr-4 font-medium">{t('until')}</th>
                <th className="py-2 font-medium">{admin('status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
                  <td className="py-3 pr-4">
                    <Link href={`/admin/announcements/${row.id}`} prefetch={false} className="font-medium hover:underline">
                      {row.title ?? admin('noTitle')}
                    </Link>
                  </td>
                  <td className="py-3 pr-4">{t(row.audience)}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">{moment(row.starts_at)}</td>
                  <td className="py-3 pr-4 whitespace-nowrap">{row.ends_at ? moment(row.ends_at) : t('noEnd')}</td>
                  <td className="py-3">
                    <AnnouncementStateBadge state={row.state} />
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
