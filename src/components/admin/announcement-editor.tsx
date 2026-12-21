'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { saveAnnouncementText, setAnnouncementPublished } from '@/lib/announcements/actions'
import { MAX_ANNOUNCEMENT, type AdminAnnouncement } from '@/lib/announcements/types'
import { AnnouncementDetailsForm } from './announcement-details-form'
import { AnnouncementStateBadge } from './announcement-state-badge'
import { EditorTabs } from './editor-tabs'
import { PublishButton } from './publish-button'
import { TitleTextForm } from './title-text-form'

export function AnnouncementEditor({ announcement, title }: { announcement: AdminAnnouncement; title: string }) {
  const t = useTranslations('Announcements')
  const admin = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  const published = announcement.status === 'published'
  const ready = routing.locales.every((language) => announcement.translations[language]?.review_status === 'reviewed')

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/announcements" className="self-start text-primary underline underline-offset-4">
        {t('title')}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{title}</h1>
        <AnnouncementStateBadge state={announcement.state} />
      </div>
      <PublishButton id={announcement.id} published={published} ready={ready} action={setAnnouncementPublished} help={t('publishHelp')} />
      <EditorTabs
        first="details"
        tabs={[
          { id: 'details', label: admin('details'), panel: <AnnouncementDetailsForm announcement={announcement} /> },
          ...routing.locales.map((language) => ({
            id: language,
            label: languages(language),
            panel: (
              <TitleTextForm
                language={language}
                text={announcement.translations[language]}
                english={language === 'en' ? undefined : announcement.translations.en}
                onSave={(values, version) => saveAnnouncementText(announcement.id, values, version)}
                warning={published ? t('unpublishWarning') : undefined}
                label={t('text')}
                maxText={MAX_ANNOUNCEMENT}
              />
            ),
          })),
        ]}
      />
    </div>
  )
}
