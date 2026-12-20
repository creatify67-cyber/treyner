'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { saveWorkout } from '@/lib/workouts/actions'
import type { Workout } from '@/lib/workouts/types'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'
import { WorkoutFields } from './workout-fields'

type Props = { workout: Workout; version: SharedVersion }

export function WorkoutDetailsForm({ workout, version }: Props) {
  const t = useTranslations('Admin')
  const { save, edited, ...progress } = useSave(null, version)
  const [draft, setDraft] = useState({
    slug: workout.slug,
    level: workout.level,
    goal: workout.goal,
    bodyArea: workout.body_area,
  })

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        save((current) => saveWorkout({ id: workout.id, ...draft }, current ?? ''))
      }}
    >
      <WorkoutFields
        draft={draft}
        onChange={(part) => {
          setDraft({ ...draft, ...part })
          edited()
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
