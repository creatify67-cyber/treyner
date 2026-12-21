'use client'

import { Check, Moon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import type { DayState } from '@/lib/plans/schedule'
import type { PlanWorkout } from '@/lib/plans/workout-info'
import { addDays } from '@/lib/progress/days'
import { cn } from '@/lib/utils'

type Props = {
  days: (string | null)[]
  workouts: ReadonlyMap<string, PlanWorkout>
  /** For a plan someone follows: when it began, and how each day went. */
  followed?: { startDate: string; states: DayState[]; day: number }
}

const looks: Record<DayState, string> = {
  done: 'bg-primary text-primary-foreground',
  missed: 'border-2 border-dashed border-input text-muted-foreground',
  today: 'border-2 border-primary font-bold',
  rest: 'bg-muted text-muted-foreground',
  upcoming: 'border',
}

/** Every day of a plan as a grid. The line under it tells about the chosen day. */
export function PlanCalendar({ days, workouts, followed }: Props) {
  const t = useTranslations('Plans')
  const format = useFormat()
  const [chosen, setChosen] = useState<number | null>(null)
  const shown = chosen ?? (followed ? followed.day - 1 : 0)

  const what = (index: number) => {
    const id = days[index]
    return id === null ? t('rest') : (workouts.get(id)?.title ?? t('notAvailable'))
  }
  const label = (index: number) => {
    const n = index + 1
    if (!followed) return t('plainDay', { n, what: what(index) })
    const day = { n, date: format.day(addDays(followed.startDate, index), 'long'), what: what(index) }
    const state = followed.states[index]
    if (state !== 'rest') return t('dayLabel', { ...day, state: t(state) })
    return n === followed.day ? t('dayLabel', { ...day, state: t('today') }) : t('restLabel', day)
  }
  const shownId = days[shown]
  const workout = shownId ? workouts.get(shownId) : undefined

  return (
    <div className="flex flex-col gap-3">
      <ol aria-label={t('calendar')} className="grid grid-cols-7 gap-1">
        {days.map((id, index) => {
          const state = followed?.states[index] ?? (id === null ? 'rest' : 'upcoming')
          return (
            <li key={index}>
              <button
                type="button"
                aria-label={label(index)}
                aria-pressed={index === shown}
                onClick={() => setChosen(index)}
                className={cn(
                  'relative flex aspect-square min-h-11 w-full items-center justify-center rounded-lg text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  looks[state],
                  index === shown && 'ring-2 ring-ring ring-offset-1 ring-offset-background',
                )}
              >
                {index + 1}
                {state === 'done' && <Check aria-hidden className="absolute right-0.5 bottom-0.5 size-3" />}
                {state === 'rest' && <Moon aria-hidden className="absolute right-0.5 bottom-0.5 size-3" />}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="min-h-16">
        <p role="status">{label(shown)}</p>
        {workout && (
          <Link href={`/workouts/${workout.slug}`} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
            {t('see')}
          </Link>
        )}
      </div>
    </div>
  )
}
