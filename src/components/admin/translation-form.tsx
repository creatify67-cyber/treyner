'use client'

import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import type { Locale } from '@/i18n/routing'
import { saveTranslation } from '@/lib/exercises/actions'
import { translationStatus } from '@/lib/exercises/translation-status'
import type { ExerciseTranslation } from '@/lib/exercises/types'
import { SaveMessage } from './save-message'
import { TextStateBadge } from './status-badge'
import { useSave } from './use-save'

type Props = {
  exerciseId: string
  language: Locale
  text?: ExerciseTranslation
  /** Shown beside each field while translating into another language. */
  english?: ExerciseTranslation
  published: boolean
}

const three = (items: string[] = []) => [0, 1, 2].map((index) => items[index] ?? '')

export function TranslationForm({ exerciseId, language, text, english, published }: Props) {
  const t = useTranslations('Admin')
  const stepsId = useId()
  const { save, edited, ...progress } = useSave(text?.updated_at ?? null)
  const [draft, setDraft] = useState({
    name: text?.name ?? '',
    cues: three(text?.cues),
    commonMistake: text?.common_mistake ?? '',
    breathingCue: text?.breathing_cue ?? '',
    phaseLabels: three(text?.phase_labels),
    instructions: (text?.instructions ?? []).join('\n'),
  })

  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }
  const changeItem = (field: 'cues' | 'phaseLabels', index: number, value: string) =>
    change({ [field]: draft[field].map((item, at) => (at === index ? value : item)) })

  const state = translationStatus(text ?? null)
  const complete =
    translationStatus({
      name: draft.name,
      cues: draft.cues,
      common_mistake: draft.commonMistake,
      breathing_cue: draft.breathingCue,
      review_status: 'reviewed',
    }) === 'reviewed'

  const submit = (reviewed: boolean) =>
    save((version) =>
      saveTranslation(
        {
          exerciseId,
          language,
          name: draft.name,
          instructions: draft.instructions.split('\n'),
          cues: draft.cues,
          commonMistake: draft.commonMistake,
          breathingCue: draft.breathingCue,
          phaseLabels: draft.phaseLabels,
          reviewed,
        },
        version,
      ),
    )

  const hint = (value?: string | null) => (english && value ? `${t('english')}: ${value}` : undefined)
  const phases = [t('phaseDown'), t('phaseHold'), t('phaseUp')]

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
        label={t('name')}
        hint={hint(english?.name)}
        lang={language}
        value={draft.name}
        maxLength={200}
        required
        onChange={(event) => change({ name: event.target.value })}
      />
      {draft.cues.map((cue, index) => (
        <TextField
          key={index}
          label={t('cue', { n: index + 1 })}
          hint={hint(english?.cues[index])}
          lang={language}
          value={cue}
          maxLength={200}
          onChange={(event) => changeItem('cues', index, event.target.value)}
        />
      ))}
      <TextField
        label={t('mistake')}
        hint={hint(english?.common_mistake)}
        lang={language}
        value={draft.commonMistake}
        maxLength={300}
        onChange={(event) => change({ commonMistake: event.target.value })}
      />
      <TextField
        label={t('breathing')}
        hint={hint(english?.breathing_cue)}
        lang={language}
        value={draft.breathingCue}
        maxLength={300}
        onChange={(event) => change({ breathingCue: event.target.value })}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        {draft.phaseLabels.map((label, index) => (
          <TextField
            key={index}
            label={t('phase', { phase: phases[index] })}
            lang={language}
            value={label}
            maxLength={40}
            onChange={(event) => changeItem('phaseLabels', index, event.target.value)}
          />
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={stepsId} className="text-sm text-muted-foreground">
          {t('instructions')}
        </label>
        <textarea
          id={stepsId}
          lang={language}
          rows={7}
          value={draft.instructions}
          onChange={(event) => change({ instructions: event.target.value })}
          className="w-full rounded-lg border border-input bg-card px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {english && english.instructions.length > 0 && (
          <div lang="en" className="text-sm text-muted-foreground">
            {t('english')}:
            <ol className="list-decimal pl-5">
              {english.instructions.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>
        )}
      </div>

      {!complete && <p className="text-muted-foreground">{t('fillAll')}</p>}
      {published && progress.dirty && <p>{t('unpublishWarning')}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          className="h-11 px-4 text-base"
          disabled={progress.saving || !complete}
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
