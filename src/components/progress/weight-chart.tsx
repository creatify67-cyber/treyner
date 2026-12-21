'use client'

import { useTranslations } from 'next-intl'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { SelectField } from '@/components/select-field'
import { useFormat } from '@/i18n/format'
import { bodyFields, type BodyEntry, type BodyField } from '@/lib/body/types'
import { chartScale } from '@/lib/progress/chart'
import { addDays } from '@/lib/progress/days'

const periods = { months3: 91, year: 365, all: null } as const
type Period = keyof typeof periods

/** More points than this would run into each other, so the line goes without dots. */
const MAX_DOTS = 30

/** One measurement over time. The figure above the line is the newest value, or the one pointed at. */
export function WeightChart({ entries, today }: { entries: readonly BodyEntry[]; today: string }) {
  const t = useTranslations('Body')
  const format = useFormat()
  const fields = bodyFields.filter((name) => entries.some((entry) => entry[name] !== null))
  const [picked, setPicked] = useState<BodyField>('weightKg')
  const [period, setPeriod] = useState<Period>('months3')
  const [chosen, setChosen] = useState<string | null>(null)

  const field = fields.includes(picked) ? picked : fields[0]
  const length = periods[period]
  const since = length === null ? '' : addDays(today, -length)
  const points = entries
    .flatMap((entry) => {
      const value = entry[field]
      return value !== null && entry.date >= since ? [{ day: entry.date, value }] : []
    })
    .reverse()
  const unit = (value: number) => t(field === 'weightKg' ? 'kg' : 'cm', { value: format.number(value) })

  return (
    <section className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <SelectField
          testId="chart-field"
          label={t('show')}
          value={field}
          options={fields.map((name) => ({ value: name, label: t(name) }))}
          onChange={(value) => setPicked(value as BodyField)}
        />
        <SelectField
          testId="chart-period"
          label={t('period')}
          value={period}
          options={(Object.keys(periods) as Period[]).map((name) => ({ value: name, label: t(name) }))}
          onChange={(value) => setPeriod(value as Period)}
        />
      </div>
      {points.length === 0 ? (
        <p>{t('emptyPeriod')}</p>
      ) : (
        <Plot name={t(field)} points={points} today={today} chosen={chosen} onChoose={setChosen} unit={unit} />
      )}
    </section>
  )
}

type PlotProps = {
  name: string
  points: { day: string; value: number }[]
  today: string
  chosen: string | null
  onChoose: (day: string) => void
  unit: (value: number) => string
}

function Plot({ name, points, today, chosen, onChoose, unit }: PlotProps) {
  const t = useTranslations('Body')
  const format = useFormat()
  const first = points[0]
  const index = points.findIndex((point) => point.day === chosen)
  const last = points[points.length - 1]
  const shown = points[index] ?? last
  // After a flight west the newest entry can be dated tomorrow.
  const end = last.day > today ? last.day : today
  const scale = chartScale(points, first.day, end)
  // The browser's data for our languages differs on the minus sign, so it is ours.
  const change = Math.round((shown.value - first.value) * 100) / 100
  const signed = `${change > 0 ? '+' : change < 0 ? '−' : ''}${unit(Math.abs(change))}`

  const onKeyDown = (event: KeyboardEvent) => {
    const at = points.indexOf(shown)
    const next = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: points.length - 1 }[event.key]
    if (next === undefined) return
    event.preventDefault()
    if (points[next]) onChoose(points[next].day)
  }
  const pointAt = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const distance = (day: string) => Math.abs(scale.x(day) - x)
    onChoose(points.reduce((best, point) => (distance(point.day) < distance(best.day) ? point : best)).day)
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="status">
        <p data-testid="chart-value" className="text-4xl font-bold">
          {unit(shown.value)}
        </p>
        <p className="text-muted-foreground">{format.day(shown.day, 'long')}</p>
        {shown !== first && (
          <p data-testid="chart-change">{t('change', { change: signed, day: format.day(first.day, 'long') })}</p>
        )}
      </div>
      <div className="pt-2 pr-2 pl-10">
        <div
          role="group"
          tabIndex={0}
          aria-label={t('chart', { name })}
          onKeyDown={onKeyDown}
          onPointerDown={pointAt}
          onPointerMove={pointAt}
          className="relative h-48 touch-pan-y focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
        >
          {scale.ticks.map((tick) => (
            <div key={tick} aria-hidden className="absolute inset-x-0 border-t" style={{ bottom: `${scale.y(tick) * 100}%` }}>
              <span className="absolute right-full -translate-y-1/2 pr-2 text-xs text-muted-foreground tabular-nums">{format.number(tick)}</span>
            </div>
          ))}
          <span aria-hidden className="absolute inset-y-0 w-px bg-muted-foreground" style={{ left: `${scale.x(shown.day) * 100}%` }} />
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <polyline
              points={points.map(({ day, value }) => `${scale.x(day) * 100},${(1 - scale.y(value)) * 100}`).join(' ')}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {points
            .filter((point) => points.length <= MAX_DOTS || point === shown)
            .map((point) => (
              <span
                key={point.day}
                aria-hidden
                className="absolute -translate-x-1/2 translate-y-1/2 rounded-full bg-primary ring-2 ring-background"
                style={{
                  width: point === shown ? 12 : 8,
                  height: point === shown ? 12 : 8,
                  left: `${scale.x(point.day) * 100}%`,
                  bottom: `${scale.y(point.value) * 100}%`,
                }}
              />
            ))}
        </div>
        <p aria-hidden className="flex justify-between pt-3 text-xs text-muted-foreground">
          <span>{format.day(first.day, 'long')}</span>
          {first.day !== end && <span>{format.day(end, 'long')}</span>}
        </p>
      </div>
    </div>
  )
}
