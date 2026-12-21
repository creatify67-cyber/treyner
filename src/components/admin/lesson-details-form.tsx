'use client'

import { X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { MuscleMap } from '@/components/muscle-map'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { muscles, type Muscle } from '@/lib/import/types'
import { saveLesson } from '@/lib/lessons/actions'
import type { AdminLesson } from '@/lib/lessons/types'
import { ChoiceChips } from './choice-chips'
import { ExercisePicker } from './exercise-picker'
import { SaveMessage } from './save-message'
import { StatusBadge } from './status-badge'
import { Thumbnail } from './thumbnail'
import { useSave } from './use-save'

/** Address, place in the list, the figure and the body map. */
export function LessonDetailsForm({ lesson }: { lesson: AdminLesson }) {
  const t = useTranslations('Lessons')
  const admin = useTranslations('Admin')
  const names = useTranslations('Muscle')
  const { save, edited, ...progress } = useSave(lesson.updated_at)
  const [draft, setDraft] = useState({
    slug: lesson.slug,
    position: String(lesson.position),
    exercise: lesson.exercise,
    main: lesson.main_muscles,
    helpers: lesson.helper_muscles,
  })
  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }
  const options = muscles.map((value) => ({ value, label: names(value) }))
  const without = (list: Muscle[], taken: Muscle[]) => list.filter((muscle) => !taken.includes(muscle))
  const { exercise } = draft

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save((version) =>
          saveLesson(
            {
              id: lesson.id,
              slug: draft.slug,
              position: draft.position.trim() === '' ? NaN : Number(draft.position),
              exerciseId: exercise?.id ?? null,
              mainMuscles: draft.main,
              helperMuscles: draft.helpers,
            },
            version ?? '',
          ),
        )
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <TextField
          label={admin('slug')}
          hint={admin('slugHint')}
          value={draft.slug}
          maxLength={80}
          required
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => change({ slug: event.target.value })}
        />
        <TextField
          label={t('position')}
          hint={t('positionHint')}
          type="number"
          inputMode="numeric"
          min={0}
          max={999}
          required
          value={draft.position}
          onChange={(event) => change({ position: event.target.value })}
        />
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('figure')}</h2>
        {exercise ? (
          <div className="flex items-center gap-3 rounded-lg border p-2">
            <Thumbnail source={exercise.art_source} frames={exercise.art_frames} />
            <span className="flex-1 font-medium">{exercise.name}</span>
            {exercise.status === 'draft' && <StatusBadge status="draft" testId="figure-status" />}
            <Button
              type="button"
              variant="outline"
              className="size-11"
              aria-label={admin('remove', { name: exercise.name })}
              onClick={() => change({ exercise: null })}
            >
              <X aria-hidden />
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground">{t('noFigure')}</p>
        )}
        <ExercisePicker onPick={(choice) => change({ exercise: choice })} />
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-xl font-semibold">{t('bodyMap')}</h2>
          <p className="text-muted-foreground">{t('bodyMapHint')}</p>
        </div>
        <ChoiceChips
          legend={admin('mainMuscles')}
          options={options}
          chosen={draft.main}
          onChange={(main) => change({ main, helpers: without(draft.helpers, main) })}
        />
        <ChoiceChips
          legend={admin('helperMuscles')}
          options={options}
          chosen={draft.helpers}
          onChange={(helpers) => change({ helpers, main: without(draft.main, helpers) })}
        />
        {draft.main.length > 0 && <MuscleMap main={draft.main} helpers={draft.helpers} className="w-60" />}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {admin('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
