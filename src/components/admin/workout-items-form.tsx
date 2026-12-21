'use client'

import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState, type ReactNode } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { findExercises, saveWorkoutItems } from '@/lib/workouts/actions'
import { workoutDuration } from '@/lib/workouts/duration'
import { MAX_ITEMS, type ExerciseChoice, type WorkoutItem } from '@/lib/workouts/types'
import { SaveMessage } from './save-message'
import { StatusBadge } from './status-badge'
import { Thumbnail } from './thumbnail'
import { useSave, type SharedVersion } from './use-save'

type CountBy = 'reps' | 'seconds'
type Row = { key: string; exercise: ExerciseChoice; countBy: CountBy; amount: string; rest: string }

const limits = { reps: [1, 100], seconds: [5, 600] } as const
const toRow = (item: WorkoutItem): Row => ({
  key: crypto.randomUUID(),
  exercise: item.exercise,
  countBy: item.reps === null ? 'seconds' : 'reps',
  amount: String(item.reps ?? item.seconds),
  rest: String(item.restSeconds),
})
const numberOr = (value: string, fallback: number) => (value.trim() === '' ? fallback : Number(value))

type Props = {
  workoutId: string
  items: WorkoutItem[]
  version: SharedVersion
  /** Seconds of rest a new row starts with. */
  defaultRest: number
}

export function WorkoutItemsForm({ workoutId, items, version, defaultRest }: Props) {
  const t = useTranslations('Admin')
  const locale = useLocale()
  const { save, edited, ...progress } = useSave(null, version)
  const [rows, setRows] = useState<Row[]>(() => items.map(toRow))
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; list: ExerciseChoice[] } | null>(null)

  useEffect(() => {
    if (!query.trim()) return
    let current = true
    const timer = setTimeout(async () => {
      const list = await findExercises(query, locale).catch(() => [])
      if (current) setFound({ query, list })
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [query, locale])
  const results = query.trim() && found?.query === query ? found.list : null

  const change = (next: Row[]) => {
    setRows(next)
    edited()
  }
  const update = (key: string, part: Partial<Row>) => change(rows.map((row) => (row.key === key ? { ...row, ...part } : row)))
  const move = (index: number, step: number) => {
    const next = [...rows]
    ;[next[index], next[index + step]] = [next[index + step], next[index]]
    change(next)
  }
  const add = (exercise: ExerciseChoice) =>
    change([...rows, { key: crypto.randomUUID(), exercise, countBy: 'seconds', amount: '30', rest: String(defaultRest) }])

  const seconds = workoutDuration(
    rows.map((row) => ({
      reps: row.countBy === 'reps' ? numberOr(row.amount, 0) : null,
      seconds: row.countBy === 'seconds' ? numberOr(row.amount, 0) : null,
      restSeconds: numberOr(row.rest, 0),
      tempo: row.exercise.tempo,
    })),
  )

  return (
    <form
      className="flex max-w-4xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        const list = rows.map((row) => ({
          exerciseId: row.exercise.id,
          reps: row.countBy === 'reps' ? numberOr(row.amount, NaN) : null,
          seconds: row.countBy === 'seconds' ? numberOr(row.amount, NaN) : null,
          restSeconds: numberOr(row.rest, NaN),
        }))
        save((current) => saveWorkoutItems(workoutId, list, current ?? ''))
      }}
    >
      <section className="flex flex-col gap-3">
        <TextField
          label={t('findExercise')}
          type="search"
          value={query}
          maxLength={100}
          autoComplete="off"
          onChange={(event) => setQuery(event.target.value)}
        />
        {results &&
          (results.length === 0 ? (
            <p className="text-muted-foreground">{t('nothingFound')}</p>
          ) : (
            <ul className="flex max-h-80 flex-col overflow-y-auto rounded-lg border">
              {results.map((choice) => (
                <li key={choice.id} className="flex items-center gap-3 border-b p-2 last:border-b-0">
                  <Thumbnail source={choice.art_source} frames={choice.art_frames} />
                  <span className="flex-1">{choice.name}</span>
                  {choice.status === 'draft' && <StatusBadge status="draft" testId="choice-status" />}
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 px-4 text-base"
                    aria-label={t('add', { name: choice.name })}
                    disabled={rows.length >= MAX_ITEMS}
                    onClick={() => add(choice)}
                  >
                    {t('addButton')}
                  </Button>
                </li>
              ))}
            </ul>
          ))}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('exercises')}</h2>
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t('noItems')}</p>
        ) : (
          <>
            <p className="text-muted-foreground">{t('totalTime', { minutes: Math.max(1, Math.round(seconds / 60)) })}</p>
            <ol className="flex flex-col">
              {rows.map((row, index) => {
                const name = row.exercise.name
                const [min, max] = limits[row.countBy]
                return (
                  <li key={row.key} data-testid="workout-item" className="flex flex-wrap items-end gap-3 border-b py-3">
                    <span className="w-6 pb-3 text-muted-foreground">{index + 1}</span>
                    <Thumbnail source={row.exercise.art_source} frames={row.exercise.art_frames} />
                    <span className="flex min-w-40 flex-1 flex-col gap-1 self-center">
                      <span className="font-medium">{name}</span>
                      {row.exercise.status === 'draft' && (
                        <span>
                          <StatusBadge status="draft" testId="item-status" />
                        </span>
                      )}
                    </span>
                    <Small label={t('countByShort')}>
                      <select
                        aria-label={t('countBy', { name })}
                        value={row.countBy}
                        onChange={(event) => {
                          const countBy = event.target.value as CountBy
                          update(row.key, { countBy, amount: countBy === 'reps' ? '10' : '30' })
                        }}
                        className={inputStyle}
                      >
                        <option value="reps">{t('byReps')}</option>
                        <option value="seconds">{t('bySeconds')}</option>
                      </select>
                    </Small>
                    <Small label={t('howManyShort')}>
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label={t('howMany', { name })}
                        min={min}
                        max={max}
                        required
                        value={row.amount}
                        onChange={(event) => update(row.key, { amount: event.target.value })}
                        className={`${inputStyle} w-24`}
                      />
                    </Small>
                    <Small label={t('restShort')}>
                      <input
                        type="number"
                        inputMode="numeric"
                        aria-label={t('restFor', { name })}
                        min={0}
                        max={300}
                        required
                        value={row.rest}
                        onChange={(event) => update(row.key, { rest: event.target.value })}
                        className={`${inputStyle} w-24`}
                      />
                    </Small>
                    <span className="flex gap-1">
                      <IconButton label={t('moveUp', { name })} disabled={index === 0} onClick={() => move(index, -1)}>
                        <ArrowUp aria-hidden />
                      </IconButton>
                      <IconButton
                        label={t('moveDown', { name })}
                        disabled={index === rows.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <ArrowDown aria-hidden />
                      </IconButton>
                      <IconButton
                        label={t('remove', { name })}
                        onClick={() => change(rows.filter((other) => other.key !== row.key))}
                      >
                        <X aria-hidden />
                      </IconButton>
                    </span>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 px-4 text-base" disabled={progress.saving}>
          {t('save')}
        </Button>
        <SaveMessage {...progress} />
      </div>
    </form>
  )
}

const inputStyle =
  'h-11 rounded-lg border border-input bg-card px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

/** A short visible label over a field whose full name, read aloud, also names the exercise. */
function Small({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-1 text-sm text-muted-foreground">
      <span aria-hidden>{label}</span>
      {children}
    </span>
  )
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button type="button" variant="outline" className="size-11" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  )
}
