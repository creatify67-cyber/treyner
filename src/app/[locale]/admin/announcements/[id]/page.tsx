import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { AnnouncementEditor } from '@/components/admin/announcement-editor'
import type { Locale } from '@/i18n/routing'
import { getAnnouncement } from '@/lib/announcements/queries'
import { requireRole } from '@/lib/auth/require-role'

export const instant = false

export default async function AnnouncementPage({ params }: PageProps<'/[locale]/admin/announcements/[id]'>) {
  await requireRole(['editor', 'admin'])
  const [{ id }, locale, admin] = await Promise.all([params, getLocale() as Promise<Locale>, getTranslations('Admin')])
  const announcement = await getAnnouncement(id)
  if (!announcement) notFound()

  const title = announcement.translations[locale]?.title ?? announcement.translations.en?.title ?? admin('noTitle')
  // A new editor per announcement, so nothing typed for one can end up in another.
  return <AnnouncementEditor key={announcement.id} announcement={announcement} title={title} />
}
