'use client'

import { BodyChart, filterMuscles, ViewSide, type BodyState } from 'body-muscles'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef } from 'react'
import { useFormat } from '@/i18n/format'
import type { Muscle } from '@/lib/import/types'
import { bodyState, MAIN, muscleForRegion } from '@/lib/muscle-map'
import { cn } from '@/lib/utils'

type Props = {
  main: readonly Muscle[]
  helpers?: readonly Muscle[]
  /** Makes the main muscles throb, for the effort part of a rep. */
  pulse?: boolean
  /** Outlines one muscle, for the muscle explorer. */
  chosen?: Muscle | null
  /** Makes the drawing a picker. The page must also offer the same choice as a list, for keyboards and screen readers. */
  onSelect?: (muscle: Muscle) => void
  /** The summary under the drawing; 'hidden' keeps it for screen readers only. */
  caption?: 'visible' | 'hidden'
  className?: string
}

/** Front and back body maps from `body-muscles`, with a spoken summary. */
export function MuscleMap({ main, helpers = [], pulse = false, chosen = null, onSelect, caption = 'visible', className }: Props) {
  const t = useTranslations('MuscleMap')
  const names = useTranslations('Muscle')
  const format = useFormat()
  const helpersOnly = helpers.filter((muscle) => !main.includes(muscle))
  const state = useMemo(() => bodyState(main, helpers, chosen), [main, helpers, chosen])

  return (
    <figure className={cn('flex flex-col gap-2', className)}>
      <div className={cn('grid grid-cols-2 gap-2', pulse && 'muscle-pulse', !onSelect && 'pointer-events-none')}>
        {[ViewSide.FRONT, ViewSide.BACK].map((view) => (
          <BodyView key={view} view={view} state={state} onSelect={onSelect} />
        ))}
      </div>
      <figcaption className={caption === 'hidden' ? 'sr-only' : 'text-center text-sm text-muted-foreground'}>
        {main.length > 0 && t('main', { list: format.list(main.map((muscle) => names(muscle))) })}{' '}
        {helpersOnly.length > 0 && t('helpers', { list: format.list(helpersOnly.map((muscle) => names(muscle))) })}
      </figcaption>
    </figure>
  )
}

type ViewProps = Pick<Props, 'onSelect'> & {
  view: ViewSide
  state: BodyState
  /** Marks each muscle with a step from 1 to 4, coloured by the style sheet. */
  levels?: ReadonlyMap<Muscle, number>
}

export function BodyView({ view, state, levels, onSelect }: ViewProps) {
  const box = useRef<HTMLDivElement>(null)
  const chart = useRef<BodyChart | null>(null)
  const select = useRef(onSelect)
  useEffect(() => {
    select.current = onSelect
  })

  useEffect(() => {
    const container = box.current
    if (!container) return
    const made = new BodyChart(container, {
      view,
      bodyState: {},
      showViewLabel: false,
      enableTransitions: true,
      onMuscleClick: (region) => {
        const muscle = muscleForRegion(region)
        if (muscle) select.current?.(muscle)
      },
    })
    // The drawing is for the eyes only: its names are English and every shape is a tab stop.
    const wrapper = container.firstElementChild as HTMLElement
    wrapper.setAttribute('aria-hidden', 'true')
    wrapper.removeAttribute('role')
    wrapper.style.padding = '0'
    const regions = filterMuscles(view)
    container.querySelectorAll('path.body-chart-muscle').forEach((path, index) => {
      path.setAttribute('tabindex', '-1')
      path.setAttribute('data-region', regions[index]?.id ?? '')
    })
    chart.current = made
    return () => {
      made.destroy()
      chart.current = null
    }
  }, [view])

  useEffect(() => {
    chart.current?.update({ bodyState: state })
    box.current?.querySelectorAll('path.body-chart-muscle').forEach((path) => {
      const region = path.getAttribute('data-region') ?? ''
      path.toggleAttribute('data-main', state[region]?.intensity === MAIN)
      const muscle = muscleForRegion(region)
      path.setAttribute('data-level', String((muscle && levels?.get(muscle)) ?? 0))
    })
  }, [state, levels])

  return <div ref={box} className="aspect-[35/93] w-full" data-view={view.toLowerCase()} />
}
