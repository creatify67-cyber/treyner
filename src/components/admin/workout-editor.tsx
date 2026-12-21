'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { saveWorkoutText, setWorkoutPublished } from '@/lib/workouts/actions'
import { workoutDuration } from '@/lib/workouts/duration'
import type { Workout } from '@/lib/workouts/types'
import { EditorTabs } from './editor-tabs'
import { PublishButton } from './publish-button'
import { StatusBadge } from './status-badge'
import { TitleTextForm } from './title-text-form'
import { WorkoutDetailsForm } from './workout-details-form'
import { WorkoutItemsForm } from './workout-items-form'

type Props = { workout: Workout; title: string; defaultRest: number }

export function WorkoutEditor({ workout, title, defaultRest }: Props) {
  const t = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  // Details and exercises both save the workout row, so they share its version.
  const version = useState<string | null>(workout.updated_at)

  const published = workout.status === 'published'
  const ready =
    workout.items.length > 0 &&
    workout.items.every((item) => item.exercise.status === 'published') &&
    routing.locales.every((language) => workout.translations[language]?.review_status === 'reviewed')
  const minutes = Math.max(1, Math.round(workoutDuration(workout.items.map((item) => ({ ...item, tempo: item.exercise.tempo }))) / 60))

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/workouts" className="self-start text-primary underline underline-offset-4">
        {t('workouts')}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{title}</h1>
        <StatusBadge status={workout.status} testId="workout-status" />
        {workout.items.length > 0 && <span className="text-muted-foreground">{t('totalTime', { minutes })}</span>}
      </div>
      <PublishButton
        id={workout.id}
        published={published}
        ready={ready}
        action={setWorkoutPublished}
        help={t('workoutPublishHelp')}
      />

      <EditorTabs
        first="exercises"
        tabs={[
          { id: 'details', label: t('workoutDetails'), panel: <WorkoutDetailsForm workout={workout} version={version} /> },
          {
            id: 'exercises',
            label: t('exercises'),
            panel: <WorkoutItemsForm workoutId={workout.id} items={workout.items} version={version} defaultRest={defaultRest} />,
          },
          ...routing.locales.map((language) => ({
            id: language,
            label: languages(language),
            panel: (
              <TitleTextForm
                language={language}
                text={workout.translations[language]}
                english={language === 'en' ? undefined : workout.translations.en}
                onSave={(values, current) => saveWorkoutText({ workoutId: workout.id, ...values }, current)}
                warning={published ? t('workoutUnpublishWarning') : undefined}
              />
            ),
          })),
        ]}
      />
    </div>
  )
}
