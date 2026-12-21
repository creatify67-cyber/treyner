'use client'

import { useTranslations } from 'next-intl'
import { SelectField } from '@/components/select-field'
import { TextField } from '@/components/text-field'
import type { NewPlanInput } from '@/lib/plans/admin-types'
import { planKinds } from '@/lib/plans/types'

const levels = ['beginner', 'intermediate', 'advanced'] as const

type Props = { draft: NewPlanInput; onChange: (part: Partial<NewPlanInput>) => void }

/** Address, kind and level: the same on the new-plan page and in the editor. */
export function PlanFields({ draft, onChange }: Props) {
  const t = useTranslations('Admin')
  const kinds = useTranslations('PlanKind')
  const levelNames = useTranslations('Level')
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
        testId="plan-kind"
        label={t('kind')}
        value={draft.kind}
        options={planKinds.map((value) => ({ value, label: kinds(value) }))}
        onChange={(value) => onChange({ kind: value as NewPlanInput['kind'] })}
      />
      <SelectField
        testId="plan-level"
        label={t('level')}
        value={draft.level}
        options={levels.map((value) => ({ value, label: levelNames(value) }))}
        onChange={(value) => onChange({ level: value as NewPlanInput['level'] })}
      />
    </div>
  )
}
