'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { SelectField } from '@/components/select-field'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { savePlanDays } from '@/lib/plans/admin-actions'
import type { AdminPlan } from '@/lib/plans/admin-types'
import { MAX_DAYS } from '@/lib/plans/types'
import type { WorkoutRow } from '@/lib/workouts/types'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'

type Props = { plan: AdminPlan; workouts: WorkoutRow[]; version: SharedVersion }

const usualLength = { plan: 28, challenge: 30 }

/** The calendar: a workout or rest for each day. */
export function PlanDaysForm({ plan, workouts, version }: Props) {
  const t = useTranslations('Admin')
  const { save, edited, ...progress } = useSave(null, version)
  const [length, setLength] = useState(String(plan.days.length || usualLength[plan.kind]))
  // Always the longest there can be, so days cut off by mistake come back with the number.
  const [all, setAll] = useState<(string | null)[]>(() => Array.from({ length: MAX_DAYS }, (_, index) => plan.days[index] ?? null))

  const count = Number(length)
  const valid = Number.isInteger(count) && count >= 1 && count <= MAX_DAYS
  const days = valid ? all.slice(0, count) : []
  const training = days.filter((day) => day !== null).length
  const change = (next: (string | null)[]) => {
    setAll(next)
    edited()
  }
  const options = [
    { value: '', label: t('restDay') },
    ...workouts.map(({ id, title, slug, status }) => ({
      value: id,
      label: status === 'published' ? (title ?? slug) : t('draftWorkout', { title: title ?? slug }),
    })),
  ]

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) save((current) => savePlanDays(plan.id, days, current ?? ''))
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-40">
          <TextField
            label={t('length')}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_DAYS}
            required
            value={length}
            onChange={(event) => {
              setLength(event.target.value)
              edited()
            }}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4 text-base"
          disabled={!valid || count <= 7}
          onClick={() => change(all.map((_, index) => all[index % 7]))}
        >
          {t('copyWeek')}
        </Button>
        <p className="pb-2.5 text-muted-foreground">{t('daySummary', { workouts: training, rest: days.length - training })}</p>
      </div>
      <ol className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {days.map((day, index) => (
          <li key={index}>
            <SelectField
              testId="plan-day"
              label={t('dayNumber', { n: index + 1 })}
              value={day ?? ''}
              options={options}
              onChange={(value) => change(all.map((old, other) => (other === index ? value || null : old)))}
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
