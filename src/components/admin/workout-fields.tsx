'use client'

import { useTranslations } from 'next-intl'
import { SelectField } from '@/components/select-field'
import { TextField } from '@/components/text-field'
import type { Level } from '@/lib/import/types'
import { bodyAreas, goals, type NewWorkoutInput } from '@/lib/workouts/types'

const levels = ['beginner', 'intermediate', 'advanced'] as const satisfies Level[]

type Props = { draft: NewWorkoutInput; onChange: (part: Partial<NewWorkoutInput>) => void }

/** Address, level, goal and body area: the same on the new-workout page and in the editor. */
export function WorkoutFields({ draft, onChange }: Props) {
  const t = useTranslations('Admin')
  const levelNames = useTranslations('Level')
  const goalNames = useTranslations('Goal')
  const areaNames = useTranslations('BodyArea')

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <TextField
          label={t('slug')}
          hint={t('slugHint')}
          value={draft.slug}
          maxLength={80}
          required
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange({ slug: event.target.value })}
        />
      </div>
      <SelectField
        testId="workout-level"
        label={t('level')}
        value={draft.level}
        options={levels.map((value) => ({ value, label: levelNames(value) }))}
        onChange={(value) => onChange({ level: value as Level })}
      />
      <SelectField
        testId="workout-goal"
        label={t('goal')}
        value={draft.goal}
        options={goals.map((value) => ({ value, label: goalNames(value) }))}
        onChange={(value) => onChange({ goal: value as NewWorkoutInput['goal'] })}
      />
      <SelectField
        testId="workout-body-area"
        label={t('bodyArea')}
        value={draft.bodyArea}
        options={bodyAreas.map((value) => ({ value, label: areaNames(value) }))}
        onChange={(value) => onChange({ bodyArea: value as NewWorkoutInput['bodyArea'] })}
      />
    </div>
  )
}
