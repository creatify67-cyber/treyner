'use client'

import { useTranslations } from 'next-intl'
import { useState, type KeyboardEvent } from 'react'
import { Link } from '@/i18n/navigation'
import { routing } from '@/i18n/routing'
import { setWorkoutPublished } from '@/lib/workouts/actions'
import { workoutDuration } from '@/lib/workouts/duration'
import type { Workout } from '@/lib/workouts/types'
import { PublishButton } from './publish-button'
import { StatusBadge } from './status-badge'
import { WorkoutDetailsForm } from './workout-details-form'
import { WorkoutItemsForm } from './workout-items-form'
import { WorkoutTextForm } from './workout-text-form'

const tabs = ['details', 'exercises', ...routing.locales] as const
type Tab = (typeof tabs)[number]

type Props = { workout: Workout; title: string }

export function WorkoutEditor({ workout, title }: Props) {
  const t = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  const [tab, setTab] = useState<Tab>('exercises')
  // Details and exercises both save the workout row, so they share its version.
  const version = useState<string | null>(workout.updated_at)

  const published = workout.status === 'published'
  const ready =
    workout.items.length > 0 &&
    workout.items.every((item) => item.exercise.status === 'published') &&
    routing.locales.every((language) => workout.translations[language]?.review_status === 'reviewed')
  const minutes = Math.max(1, Math.round(workoutDuration(workout.items.map((item) => ({ ...item, tempo: item.exercise.tempo }))) / 60))

  const open = (next: Tab) => setTab(next)
  const moveWithArrows = (event: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = tabs[(tabs.indexOf(tab) + step + tabs.length) % tabs.length]
    open(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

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

      <div role="tablist" className="flex flex-wrap gap-1 border-b" onKeyDown={moveWithArrows}>
        {tabs.map((item) => (
          <button
            key={item}
            id={`tab-${item}`}
            type="button"
            role="tab"
            aria-selected={item === tab}
            aria-controls={`panel-${item}`}
            tabIndex={item === tab ? 0 : -1}
            onClick={() => open(item)}
            className="-mb-px border-b-2 border-transparent px-4 py-3 text-muted-foreground hover:text-foreground aria-selected:border-primary aria-selected:text-foreground"
          >
            {item === 'details' ? t('workoutDetails') : item === 'exercises' ? t('exercises') : languages(item)}
          </button>
        ))}
      </div>

      {/* Every panel stays mounted, so switching tabs never loses what was typed. */}
      <div role="tabpanel" id="panel-details" aria-labelledby="tab-details" hidden={tab !== 'details'}>
        <WorkoutDetailsForm workout={workout} version={version} />
      </div>
      <div role="tabpanel" id="panel-exercises" aria-labelledby="tab-exercises" hidden={tab !== 'exercises'}>
        <WorkoutItemsForm workoutId={workout.id} items={workout.items} version={version} />
      </div>
      {routing.locales.map((language) => (
        <div key={language} role="tabpanel" id={`panel-${language}`} aria-labelledby={`tab-${language}`} hidden={tab !== language}>
          <WorkoutTextForm
            workoutId={workout.id}
            language={language}
            text={workout.translations[language]}
            english={language === 'en' ? undefined : workout.translations.en}
            published={published}
          />
        </div>
      ))}
    </div>
  )
}
