'use client'

import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { saveLessonText, setLessonPublished } from '@/lib/lessons/actions'
import { MAX_LESSON, type AdminLesson } from '@/lib/lessons/types'
import { EditorTabs } from './editor-tabs'
import { LessonDetailsForm } from './lesson-details-form'
import { PublishButton } from './publish-button'
import { StatusBadge } from './status-badge'
import { TitleTextForm } from './title-text-form'

export function LessonEditor({ lesson, title }: { lesson: AdminLesson; title: string }) {
  const t = useTranslations('Lessons')
  const admin = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  const published = lesson.status === 'published'
  const ready =
    (!lesson.exercise || lesson.exercise.status === 'published') &&
    routing.locales.every((language) => lesson.translations[language]?.review_status === 'reviewed')

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/lessons" className="self-start text-primary underline underline-offset-4">
        {t('title')}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{title}</h1>
        <StatusBadge status={lesson.status} testId="lesson-status" />
      </div>
      <PublishButton id={lesson.id} published={published} ready={ready} action={setLessonPublished} help={t('publishHelp')} />
      <EditorTabs
        first="details"
        tabs={[
          { id: 'details', label: admin('details'), panel: <LessonDetailsForm lesson={lesson} /> },
          ...routing.locales.map((language) => ({
            id: language,
            label: languages(language),
            panel: (
              <TitleTextForm
                language={language}
                text={lesson.translations[language]}
                english={language === 'en' ? undefined : lesson.translations.en}
                onSave={(values, version) => saveLessonText(lesson.id, values, version)}
                warning={published ? t('unpublishWarning') : undefined}
                label={t('text')}
                hint={t('textHint')}
                maxText={MAX_LESSON}
                rows={14}
                needsText
              />
            ),
          })),
        ]}
      />
    </div>
  )
}
