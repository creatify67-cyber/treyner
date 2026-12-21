'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { savePlanText, setPlanPublished } from '@/lib/plans/admin-actions'
import type { AdminPlan } from '@/lib/plans/admin-types'
import type { WorkoutRow } from '@/lib/workouts/types'
import { EditorTabs } from './editor-tabs'
import { PlanDaysForm } from './plan-days-form'
import { PlanDetailsForm } from './plan-details-form'
import { PublishButton } from './publish-button'
import { StatusBadge } from './status-badge'
import { TitleTextForm } from './title-text-form'

export function PlanEditor({ plan, workouts, title }: { plan: AdminPlan; workouts: WorkoutRow[]; title: string }) {
  const t = useTranslations('Admin')
  const kinds = useTranslations('PlanKind')
  const languages = useTranslations('LanguageName')
  // Details and days both save the plan row, so they share its version.
  const version = useState<string | null>(plan.updated_at)

  const published = plan.status === 'published'
  const online = new Set(workouts.filter((workout) => workout.status === 'published').map((workout) => workout.id))
  const ready =
    plan.days.some((day) => day !== null) &&
    plan.days.every((day) => day === null || online.has(day)) &&
    routing.locales.every((language) => plan.translations[language]?.review_status === 'reviewed')

  return (
    <div className="flex flex-col gap-6">
      <Link href="/admin/plans" className="self-start text-primary underline underline-offset-4">
        {t('plans')}
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-3xl font-bold">{title}</h1>
        <StatusBadge status={plan.status} testId="plan-status" />
        <span className="text-muted-foreground">{kinds(plan.kind)}</span>
      </div>
      <PublishButton id={plan.id} published={published} ready={ready} action={setPlanPublished} help={t('planPublishHelp')} />

      <EditorTabs
        first="days"
        tabs={[
          { id: 'details', label: t('workoutDetails'), panel: <PlanDetailsForm plan={plan} version={version} /> },
          { id: 'days', label: t('days'), panel: <PlanDaysForm plan={plan} workouts={workouts} version={version} /> },
          ...routing.locales.map((language) => ({
            id: language,
            label: languages(language),
            panel: (
              <TitleTextForm
                language={language}
                text={plan.translations[language]}
                english={language === 'en' ? undefined : plan.translations.en}
                onSave={(values, current) => savePlanText({ planId: plan.id, ...values }, current)}
                warning={published ? t('planUnpublishWarning') : undefined}
              />
            ),
          })),
        ]}
      />
    </div>
  )
}
