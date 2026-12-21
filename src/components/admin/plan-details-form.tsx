'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { savePlan } from '@/lib/plans/admin-actions'
import type { AdminPlan } from '@/lib/plans/admin-types'
import { PlanFields } from './plan-fields'
import { SaveMessage } from './save-message'
import { useSave, type SharedVersion } from './use-save'

export function PlanDetailsForm({ plan, version }: { plan: AdminPlan; version: SharedVersion }) {
  const t = useTranslations('Admin')
  const { save, edited, ...progress } = useSave(null, version)
  const [draft, setDraft] = useState({ slug: plan.slug, kind: plan.kind, level: plan.level, featured: plan.featured })
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }

  return (
    <form
      className="flex max-w-2xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        save((current) => savePlan({ id: plan.id, ...draft }, current ?? ''))
      }}
    >
      <PlanFields draft={draft} onChange={change} />
      <div>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={draft.featured}
            aria-describedby="featured-hint"
            onChange={(event) => change({ featured: event.target.checked })}
          />
          {t('featured')}
        </label>
        <p id="featured-hint" className="text-sm text-muted-foreground">
          {t('featuredHint')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
