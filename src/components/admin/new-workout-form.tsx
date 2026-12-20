'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { useRouter } from '@/i18n/navigation'
import type { SaveProblem } from '@/lib/exercises/types'
import { createWorkout } from '@/lib/workouts/actions'
import type { NewWorkoutInput } from '@/lib/workouts/types'
import { WorkoutFields } from './workout-fields'

export function NewWorkoutForm() {
  const t = useTranslations('Admin')
  const problem = useTranslations('SaveProblem')
  const router = useRouter()
  const [draft, setDraft] = useState<NewWorkoutInput>({
    slug: '',
    level: 'beginner',
    goal: 'stay-fit',
    bodyArea: 'full-body',
  })
  const [failed, setFailed] = useState<SaveProblem | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        start(async () => {
          const result = await createWorkout(draft).catch(() => ({ ok: false, reason: 'invalid' }) as const)
          if (result.ok) router.push(`/admin/workouts/${result.id}`)
          else start(() => setFailed(result.reason))
        })
      }}
    >
      <WorkoutFields
        draft={draft}
        onChange={(part) => {
          setDraft({ ...draft, ...part })
          setFailed(null)
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={pending}>
          {t('create')}
        </Button>
        {failed && (
          <p role="alert" className="text-destructive">
            {problem(failed)}
          </p>
        )}
      </div>
    </form>
  )
}
