'use client'

import { useTranslations } from 'next-intl'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useFormat } from '@/i18n/format'
import { barScale } from '@/lib/dashboard/scale'

type Props = {
  name: string
  /** What exactly is counted. */
  note: string
  days: string[]
  values: number[]
}

/** A count for each day. The figure above the bars is today's, or that of the day pointed at. */
export function DayBars({ name, note, days, values }: Props) {
  const t = useTranslations('Dashboard')
  const format = useFormat()
  const [chosen, setChosen] = useState<number | null>(null)
  const last = days.length - 1
  const shown = Math.min(chosen ?? last, last)
  const { ticks, high } = barScale(values)

  const onKeyDown = (event: KeyboardEvent) => {
    const next = { ArrowLeft: shown - 1, ArrowRight: shown + 1, Home: 0, End: last }[event.key]
    if (next === undefined) return
    event.preventDefault()
    if (next >= 0 && next <= last) setChosen(next)
  }
  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const index = Math.floor(((event.clientX - box.left) / box.width) * days.length)
    setChosen(Math.max(0, Math.min(last, index)))
  }

  return (
    <section aria-label={name} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-lg font-semibold">{name}</h2>
        <p role="status" className="flex items-baseline gap-2">
          <span data-testid="bar-value" className="text-2xl font-bold">
            {format.number(values[shown])}
          </span>
          <span data-testid="bar-day" className="text-muted-foreground">
            {format.day(days[shown], 'long')}
          </span>
        </p>
      </div>
      <p className="text-sm text-muted-foreground">{note}</p>
      <div className="pt-2 pl-10">
        <div
          role="group"
          tabIndex={0}
          aria-label={t('chart', { name })}
          onKeyDown={onKeyDown}
          onPointerDown={pointAt}
          onPointerMove={pointAt}
          onPointerLeave={() => setChosen(null)}
          className="relative h-36 touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          {ticks.map((tick) => (
            <div key={tick} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: `${(tick / high) * 100}%` }}>
              <span className="absolute right-full -translate-y-1/2 pr-2 text-xs text-muted-foreground tabular-nums">{format.number(tick)}</span>
            </div>
          ))}
          <div aria-hidden className="absolute inset-0 flex items-end">
            {values.map((value, index) => (
              <span key={days[index]} className={`flex h-full flex-1 items-end justify-center px-px ${index === shown ? 'bg-muted-foreground/15' : ''}`}>
                <span
                  className="w-full max-w-6 rounded-t-[4px]"
                  style={{ height: `${(value / high) * 100}%`, background: index === shown ? 'var(--heat-4)' : 'var(--heat-2)' }}
                />
              </span>
            ))}
          </div>
        </div>
        <p aria-hidden className="flex justify-between pt-2 text-xs text-muted-foreground">
          <span>{format.day(days[0], 'long')}</span>
          <span>{format.day(days[last], 'long')}</span>
        </p>
      </div>
    </section>
  )
}
