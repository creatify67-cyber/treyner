'use client'

import { ViewSide } from 'body-muscles'
import { useTranslations } from 'next-intl'
import { useId, useMemo } from 'react'
import { BodyView } from '@/components/muscle-map'
import { useFormat } from '@/i18n/format'
import type { MuscleScore } from '@/lib/progress/muscles'
import { Legend } from './legend'

const blank = {}

/** The body coloured by how much each muscle was trained, and the same facts as a list. */
export function MuscleHeat({ scores }: { scores: MuscleScore[] }) {
  const t = useTranslations('Progress')
  const names = useTranslations('Muscle')
  const format = useFormat()
  const heading = useId()
  const levels = useMemo(() => new Map(scores.map(({ muscle, level }) => [muscle, level])), [scores])
  const most = scores[0]?.score ?? 1

  return (
    <section className="flex flex-col gap-3">
      <h2 id={heading} className="text-xl font-semibold">
        {t('muscles')}
      </h2>
      {scores.length === 0 ? (
        <p>{t('musclesEmpty')}</p>
      ) : (
        <>
          <div className="muscle-heat pointer-events-none mx-auto grid w-full max-w-xs grid-cols-2 gap-2">
            {[ViewSide.FRONT, ViewSide.BACK].map((view) => (
              <BodyView key={view} view={view} state={blank} levels={levels} />
            ))}
          </div>
          <Legend title={t('exercises')} labels={[format.number(0.5) + '+', '2+', '4+', '7+']} from={1} />
          <ul aria-labelledby={heading} className="flex flex-col gap-2">
            {scores.map(({ muscle, score, level }) => (
              <li key={muscle} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_2rem] items-center gap-3 text-sm">
                <span>{names(muscle)}</span>
                <span aria-hidden className="h-2">
                  <span
                    className="block h-full rounded-r-sm"
                    style={{ width: `${(score / most) * 100}%`, background: `var(--heat-${level})` }}
                  />
                </span>
                <span className="text-right tabular-nums">{format.number(score)}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">{t('musclesNote')}</p>
        </>
      )}
    </section>
  )
}
