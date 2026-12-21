'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { addDays } from '@/lib/progress/days'
import { formatDay } from '@/lib/progress/format'
import { calendar, type DayLog } from '@/lib/progress/stats'
import { Legend } from './legend'

const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }

/** A year of days, one column a week. The line under it reads out the day that is pointed at or chosen. */
export function ActivityCalendar({ logs, today }: { logs: DayLog[]; today: string }) {
  const t = useTranslations('Progress')
  const locale = useLocale()
  const weeks = useMemo(() => calendar(logs, today), [logs, today])
  const cells = useMemo(() => new Map(weeks.flat().map((cell) => [cell.day, cell])), [weeks])
  const active = [...cells.values()].filter((cell) => cell.workouts > 0).reverse()
  const [chosen, setChosen] = useState<string | null>(null)
  const shown = cells.get(chosen ?? '') ?? cells.get(today)!
  const box = useRef<HTMLDivElement>(null)

  // Opens at today, the newest end.
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth
  }, [])

  const choose = (day: string) => {
    if (!cells.has(day)) return
    setChosen(day)
    box.current?.querySelector(`[data-day="${day}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const day =
      event.key === 'Home' ? weeks[0][0].day : event.key === 'End' ? today : steps[event.key] && addDays(shown.day, steps[event.key])
    if (!day) return
    event.preventDefault()
    choose(day)
  }
  const pointAt = (target: EventTarget) => {
    const day = (target as Element).closest<HTMLElement>('[data-day]')?.dataset.day
    if (day) setChosen(day)
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-xl font-semibold">{t('activity')}</h2>
        <p data-testid="active-days" className="text-sm text-muted-foreground">
          {t('activeDays', { count: active.length })}
        </p>
      </div>

      <div className="flex gap-1.5">
        <ul aria-hidden className="mt-5 text-[11px] leading-[15px] text-muted-foreground">
          {weeks[0].map((cell, index) => (
            <li key={cell.day} className="h-[15px]">
              {index % 2 === 0 && formatDay(cell.day, locale, { weekday: 'short' })}
            </li>
          ))}
        </ul>
        <div
          ref={box}
          role="group"
          tabIndex={0}
          aria-label={t('calendar')}
          onKeyDown={onKeyDown}
          onClick={(event) => pointAt(event.target)}
          onPointerOver={(event) => {
            if (event.pointerType === 'mouse') pointAt(event.target)
          }}
          className="relative min-w-0 flex-1 overflow-x-auto pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <div aria-hidden className="flex w-max">
            {weeks.map((week, index) => (
              <div key={week[0].day} className="w-[15px]">
                <span className="block h-5 w-0 text-[11px] leading-4 whitespace-nowrap text-muted-foreground">
                  {startsMonth(weeks, index) && formatDay(week[0].day, locale, { month: 'short' })}
                </span>
                {week.map((cell) => (
                  // The gap belongs to the day, so there is no dead space between them.
                  <span key={cell.day} data-day={cell.day} className="block size-[15px] p-px">
                    <span
                      data-level={cell.level}
                      className="block size-full rounded-[3px]"
                      style={{
                        background: `var(--heat-${cell.level})`,
                        outline: cell.day === shown.day ? '2px solid var(--foreground)' : undefined,
                        outlineOffset: '-1px',
                      }}
                    />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>

      <p role="status" data-testid="chosen-day" className="font-medium">
        {shown.workouts === 0
          ? t('emptyDay', { day: longDay(shown.day, locale) })
          : t('day', { day: longDay(shown.day, locale), count: shown.workouts, minutes: shown.minutes })}
      </p>
      <Legend title={t('minutesADay')} labels={['0', '1–9', '10–19', '20–29', '30+']} from={0} />

      {active.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-primary underline underline-offset-4">{t('showList')}</summary>
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-2 font-normal">{t('date')}</th>
                <th className="py-2 text-right font-normal">{t('workouts')}</th>
                <th className="py-2 text-right font-normal">{t('time')}</th>
              </tr>
            </thead>
            <tbody>
              {active.map((cell) => (
                <tr key={cell.day} className="border-t">
                  <td className="py-2">{longDay(cell.day, locale)}</td>
                  <td className="py-2 text-right">{cell.workouts}</td>
                  <td className="py-2 text-right">{t('minutes', { minutes: cell.minutes })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}

const longDay = (day: string, locale: string) => formatDay(day, locale, { day: 'numeric', month: 'long', year: 'numeric' })
const month = (week: { day: string }[]) => week[0].day.slice(0, 7)

/** A month is named over its first whole week, unless the next name would touch it. */
const startsMonth = (weeks: { day: string }[][], index: number) =>
  index === 0 ? month(weeks[0]) === month(weeks[2]) : month(weeks[index]) !== month(weeks[index - 1])
