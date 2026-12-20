'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { FrameLoop } from '@/components/frame-loop'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { saveExercise } from '@/lib/exercises/actions'
import { artUrl } from '@/lib/exercises/art'
import { categories, type Exercise, type Tempo } from '@/lib/exercises/types'
import { muscles, type Level, type Muscle } from '@/lib/import/types'
import { ChoiceChips } from './choice-chips'
import { commonEquipment, equipmentName } from './equipment'
import { SaveMessage } from './save-message'
import { useSave } from './use-save'

export type Section = 'details' | 'muscles' | 'art'
type Props = { exercise: Exercise; name: string; section: Section; supabaseUrl: string }

const levels: Level[] = ['beginner', 'intermediate', 'advanced']
const selectStyle = 'h-11 rounded-lg border border-input bg-card px-3 text-base text-foreground'

/** Details, muscles and art are one record, so they share one Save button. */
export function ExerciseForm({ exercise, name, section, supabaseUrl }: Props) {
  const t = useTranslations('Admin')
  const muscleNames = useTranslations('Muscle')
  const equipmentNames = useTranslations('Equipment')
  const levelNames = useTranslations('Level')
  const categoryNames = useTranslations('Category')
  const { save, edited, ...progress } = useSave(exercise.updated_at)
  const [draft, setDraft] = useState({
    level: exercise.level ?? ('beginner' as Level),
    category: exercise.category ?? categories[0],
    equipment: exercise.equipment,
    primaryMuscles: exercise.primary_muscles,
    secondaryMuscles: exercise.secondary_muscles,
    met: exercise.met?.toString() ?? '',
    artFrames: exercise.art_frames,
    tempo: exercise.tempo,
    forLaunch: exercise.for_launch,
  })

  const change = (part: Partial<typeof draft>) => {
    setDraft({ ...draft, ...part })
    edited()
  }
  const muscleOptions = muscles.map((value) => ({ value, label: muscleNames(value) }))
  const without = (list: Muscle[], taken: Muscle[]) => list.filter((muscle) => !taken.includes(muscle))
  const equipmentOptions = [...new Set<string>([...commonEquipment, ...exercise.equipment])].map((value) => ({
    value,
    label: equipmentName(equipmentNames, value),
  }))
  const seconds: [keyof Tempo, string, number][] = [
    ['down', t('down'), 0.5],
    ['hold', t('hold'), 0],
    ['up', t('up'), 0.5],
  ]

  return (
    <form
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save((version) =>
          saveExercise(
            { id: exercise.id, ...draft, met: draft.met.trim() === '' ? null : Number(draft.met) },
            version ?? exercise.updated_at,
          ),
        )
      }}
    >
      {section === 'details' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">
              {t('level')}
              <select
                className={selectStyle}
                value={draft.level}
                onChange={(event) => change({ level: event.target.value as Level })}
              >
                {levels.map((value) => (
                  <option key={value} value={value}>
                    {levelNames(value)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">
              {t('category')}
              <select
                className={selectStyle}
                value={draft.category}
                onChange={(event) => change({ category: event.target.value })}
              >
                {categories.map((value) => (
                  <option key={value} value={value}>
                    {categoryNames(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <TextField
            label={t('met')}
            hint={t('metHint')}
            type="number"
            min={0.5}
            max={25}
            step={0.1}
            value={draft.met}
            onChange={(event) => change({ met: event.target.value })}
          />
          <ChoiceChips
            legend={t('equipment')}
            options={equipmentOptions}
            chosen={draft.equipment}
            onChange={(equipment) => change({ equipment })}
          />
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={draft.forLaunch}
              onChange={(event) => change({ forLaunch: event.target.checked })}
            />
            {t('forLaunch')}
          </label>
        </>
      )}

      {section === 'muscles' && (
        <>
          <ChoiceChips
            legend={t('mainMuscles')}
            options={muscleOptions}
            chosen={draft.primaryMuscles}
            onChange={(primaryMuscles) =>
              change({ primaryMuscles, secondaryMuscles: without(draft.secondaryMuscles, primaryMuscles) })
            }
          />
          <ChoiceChips
            legend={t('helperMuscles')}
            options={muscleOptions}
            chosen={draft.secondaryMuscles}
            onChange={(secondaryMuscles) =>
              change({ secondaryMuscles, primaryMuscles: without(draft.primaryMuscles, secondaryMuscles) })
            }
          />
        </>
      )}

      {section === 'art' && (
        <div className="grid gap-6 sm:grid-cols-[18rem_1fr]">
          {exercise.art_source && draft.artFrames.length > 0 ? (
            <FrameLoop
              frames={draft.artFrames.map((path) => artUrl(supabaseUrl, exercise.art_source!, path))}
              tempo={draft.tempo}
              alt={name}
            />
          ) : (
            <p>{t('noArt')}</p>
          )}
          <div className="flex flex-col gap-4">
            <p>
              <span className="text-sm text-muted-foreground">{t('source')}: </span>
              <span lang="en">{exercise.art_source ?? '–'}</span>
            </p>
            {exercise.art_source === 'free-exercise-db' && <p>{t('draftPhotos')}</p>}
            {draft.artFrames.length > 1 && (
              <Button
                type="button"
                variant="outline"
                className="h-11 self-start px-4 text-base"
                onClick={() => change({ artFrames: draft.artFrames.toReversed() })}
              >
                {t('swapFrames')}
              </Button>
            )}
            <div className="grid grid-cols-3 gap-3">
              {seconds.map(([part, label, min]) => (
                <TextField
                  key={part}
                  label={label}
                  type="number"
                  min={min}
                  max={30}
                  step={0.5}
                  required
                  value={draft.tempo[part]}
                  onChange={(event) =>
                    change({ tempo: { ...draft.tempo, [part]: Math.max(min, event.target.valueAsNumber || 0) } })
                  }
                />
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}
