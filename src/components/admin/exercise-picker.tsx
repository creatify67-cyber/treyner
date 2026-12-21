'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { findExercises } from '@/lib/workouts/actions'
import type { ExerciseChoice } from '@/lib/workouts/types'
import { StatusBadge } from './status-badge'
import { Thumbnail } from './thumbnail'

type Props = { onPick: (exercise: ExerciseChoice) => void; disabled?: boolean }

/** Finds exercises by name while typing, drafts too. */
export function ExercisePicker({ onPick, disabled }: Props) {
  const t = useTranslations('Admin')
  const locale = useLocale()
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

  return (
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
                  disabled={disabled}
                  onClick={() => onPick(choice)}
                >
                  {t('addButton')}
                </Button>
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}
