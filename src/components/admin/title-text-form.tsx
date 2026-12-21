'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, useTransition } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { routing, type Locale } from '@/i18n/routing'
import { draftTranslation } from '@/lib/ai/actions'
import type { SaveResult } from '@/lib/exercises/types'
import type { WorkoutText } from '@/lib/workouts/types'
import { useAiReady } from './ai-ready'
import { SaveMessage } from './save-message'
import { TextStateBadge } from './status-badge'
import { useSave } from './use-save'

type Values = { language: Locale; title: string; description: string; reviewed: boolean }
type Props = {
  language: Locale
  /** What is stored in every language. */
  texts: Partial<Record<Locale, WorkoutText>>
  onSave: (values: Values, version: string | null) => Promise<SaveResult>
  /** Shown while something published has unsaved changes. */
  warning?: string
  /** Name and longest length of the text under the title. */
  label?: string
  /** How to write it. */
  hint?: string
  maxText?: number
  rows?: number
  /** For content that is nothing without its text. */
  needsText?: boolean
}

/** Title and text in one language, for everything that has them. */
export function TitleTextForm({ language, texts, onSave, warning, label, hint: how, maxText = 1000, rows = 4, needsText = false }: Props) {
  const t = useTranslations('Admin')
  const languages = useTranslations('LanguageName')
  const text = texts[language]
  const english = language === 'en' ? undefined : texts.en
  const descriptionId = useId()
  const { save, edited, ...progress } = useSave(text?.updated_at ?? null)
  const [draft, setDraft] = useState({ title: text?.title ?? '', description: text?.description ?? '' })

  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }
  const submit = (reviewed: boolean) =>
    save((version) => onSave({ language, ...draft, reviewed }, version))
  const aiReady = useAiReady()
  const [drafting, startDrafting] = useTransition()
  const [draftFailed, setDraftFailed] = useState(false)
  // English first, because most texts start there, then whatever else is written.
  const source = (['en', ...routing.locales] as Locale[]).find((other) => other !== language && texts[other])
  const askForDraft = (from: Locale, { title, description }: WorkoutText) =>
    startDrafting(async () => {
      const made = await draftTranslation({ from, to: language, title, text: description ?? '' }).catch(() => null)
      startDrafting(() => {
        setDraftFailed(!made)
        // Only fills the form: a person reads it, corrects it and saves it.
        if (made) change({ title: made.title, description: made.text.slice(0, maxText) })
      })
    })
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
      <div className="flex flex-wrap items-center gap-4">
        <TextStateBadge state={state} />
        {aiReady && source && (
          <Button
            type="button"
            variant="outline"
            className="h-11 px-4 text-base"
            disabled={drafting || progress.saving}
            onClick={() => askForDraft(source, texts[source]!)}
          >
            {drafting ? t('aiDrafting') : t('aiDraft', { language: languages(source) })}
          </Button>
        )}
      </div>
      {draftFailed && (
        <p role="alert" className="text-destructive">
          {t('aiFailed')}
        </p>
      )}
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
          {label ?? t('description')}
        </label>
        <textarea
          id={descriptionId}
          lang={language}
          rows={rows}
          maxLength={maxText}
          value={draft.description}
          aria-describedby={[how && `${descriptionId}-how`, english?.description && `${descriptionId}-hint`].filter(Boolean).join(' ') || undefined}
          onChange={(event) => change({ description: event.target.value })}
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {how && (
          <p id={`${descriptionId}-how`} className="text-sm text-muted-foreground">
            {how}
          </p>
        )}
        {english?.description && (
          <p id={`${descriptionId}-hint`} lang="en" className="text-sm whitespace-pre-line text-muted-foreground">
            {t('english')}: {english.description}
          </p>
        )}
      </div>
      {warning && progress.dirty && <p>{warning}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          className="h-11 px-4 text-base"
          disabled={progress.saving || !draft.title.trim() || (needsText && !draft.description.trim())}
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
