'use client'

import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import type { Locale } from '@/i18n/routing'
import type { SaveResult } from '@/lib/exercises/types'
import type { WorkoutText } from '@/lib/workouts/types'
import { SaveMessage } from './save-message'
import { TextStateBadge } from './status-badge'
import { useSave } from './use-save'

type Values = { language: Locale; title: string; description: string; reviewed: boolean }
type Props = {
  language: Locale
  text?: WorkoutText
  english?: WorkoutText
  onSave: (values: Values, version: string | null) => Promise<SaveResult>
  /** Shown while something published has unsaved changes. */
  warning?: string
}

/** Title and description in one language, for workouts and plans. */
export function TitleTextForm({ language, text, english, onSave, warning }: Props) {
  const t = useTranslations('Admin')
  const descriptionId = useId()
  const { save, edited, ...progress } = useSave(text?.updated_at ?? null)
  const [draft, setDraft] = useState({ title: text?.title ?? '', description: text?.description ?? '' })

  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }
  const submit = (reviewed: boolean) =>
    save((version) => onSave({ language, ...draft, reviewed }, version))
  const state = !text ? 'missing' : text.review_status === 'reviewed' ? 'reviewed' : 'needs-review'
  const hint = (value?: string | null) => (english && value ? `${t('english')}: ${value}` : undefined)

  return (
    <form
      className="flex max-w-3xl flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        submit(false)
      }}
    >
      <div>
        <TextStateBadge state={state} />
      </div>
      <TextField
        label={t('title')}
        hint={hint(english?.title)}
        lang={language}
        value={draft.title}
        maxLength={120}
        required
        onChange={(event) => change({ title: event.target.value })}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={descriptionId} className="text-sm text-muted-foreground">
          {t('description')}
        </label>
        <textarea
          id={descriptionId}
          lang={language}
          rows={4}
          maxLength={1000}
          value={draft.description}
          aria-describedby={english?.description ? `${descriptionId}-hint` : undefined}
          onChange={(event) => change({ description: event.target.value })}
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {english?.description && (
          <p id={`${descriptionId}-hint`} lang="en" className="text-sm text-muted-foreground">
            {t('english')}: {english.description}
          </p>
        )}
      </div>
      {warning && progress.dirty && <p>{warning}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          className="h-11 px-4 text-base"
          disabled={progress.saving || !draft.title.trim()}
          onClick={() => submit(true)}
        >
          {t('saveReviewed')}
        </Button>
        <Button type="submit" variant="outline" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('saveDraft')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
