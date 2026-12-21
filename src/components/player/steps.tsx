'use client'

import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { FrameLoop } from '@/components/frame-loop'
import { MuscleMap } from '@/components/muscle-map'
import { Button } from '@/components/ui/button'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import type { PublicExercise } from '@/lib/content/types'
import { artUrl } from '@/lib/exercises/art'
import { loopAt } from '@/lib/exercises/loop'
import type { PlayerItem, PlayerView } from '@/lib/player/machine'
import { formatClock } from './format'

type Act = (type: 'pause' | 'resume' | 'done' | 'skip' | 'back' | 'addRest') => void

const frames = (exercise: PublicExercise) =>
  exercise.art_frames.map((frame) => artUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', exercise.art_source, frame))
const phaseIndex = { down: 0, hold: 1, up: 2 } as const

type ExerciseProps = { exercise: PublicExercise; item: PlayerItem; view: PlayerView; locale: Locale; onAct: Act }

export function ExerciseStep({ exercise, item, view, locale, onAct }: ExerciseProps) {
  const t = useTranslations('Player')
  const library = useTranslations('Library')
  const text = pickText(exercise.texts, locale)
  const name = text?.name ?? exercise.slug
  const seconds = view.elapsedMs / 1000
  const caption = text?.phase_labels[phaseIndex[loopAt(seconds, exercise.tempo).phase]] ?? ''

  return (
    <>
      <div className="mx-auto w-full max-w-[min(100%,36dvh)]">
        <FrameLoop frames={frames(exercise)} tempo={exercise.tempo} alt={name} paused={view.paused} startAt={seconds} />
      </div>
      <p data-testid="caption" className="min-h-8 text-center text-2xl font-semibold text-primary">
        {view.paused ? '' : caption}
      </p>
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-2xl font-bold">
            {name}
          </h1>
          {item.seconds !== null ? (
            <p data-testid="countdown" className="text-6xl font-bold tabular-nums">
              {formatClock(view.remaining ?? 0)}
            </p>
          ) : (
            <p data-testid="target" className="text-5xl font-bold">
              {library('reps', { count: item.reps ?? 0 })}
            </p>
          )}
          {view.paused && <p className="text-muted-foreground">{t('paused')}</p>}
        </div>
        <MuscleMap
          main={exercise.primary_muscles}
          helpers={exercise.secondary_muscles}
          pulse={!view.paused}
          caption="hidden"
          className="w-28 shrink-0"
        />
      </div>
      <Controls view={view} onAct={onAct} back />
      <Button type="button" className="h-14 text-lg font-semibold" onClick={() => onAct('done')}>
        {t('done')}
      </Button>
    </>
  )
}

type WaitProps = { view: PlayerView; next: PublicExercise | null; locale: Locale; onAct: Act }

/** Get ready and rest: a countdown and what comes next. */
export function WaitStep({ view, next, locale, onAct }: WaitProps) {
  const t = useTranslations('Player')
  const resting = view.step.kind === 'rest'
  const name = next ? (pickText(next.texts, locale)?.name ?? next.slug) : ''

  return (
    <>
      <div className="flex flex-col items-center gap-2 py-4">
        <h1 className="text-3xl font-bold">
          {resting ? t('rest') : t('getReady')}
        </h1>
        <p data-testid="countdown" className="text-7xl font-bold tabular-nums">
          {formatClock(view.remaining ?? 0)}
        </p>
        {view.paused && <p className="text-muted-foreground">{t('paused')}</p>}
      </div>
      {next && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-lg">{t('next', { name })}</p>
          <div className="w-40">
            <FrameLoop frames={frames(next)} tempo={next.tempo} alt={name} paused={view.paused} />
          </div>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {resting && (
          <Button type="button" variant="outline" className="h-12 text-base" onClick={() => onAct('addRest')}>
            {t('addRest')}
          </Button>
        )}
        <Controls view={view} onAct={onAct} back={resting} />
        <Button type="button" className="h-14 text-lg font-semibold" onClick={() => onAct('skip')}>
          {resting ? t('skipRest') : t('startNow')}
        </Button>
      </div>
    </>
  )
}

function Controls({ view, onAct, back }: { view: PlayerView; onAct: Act; back: boolean }) {
  const t = useTranslations('Player')
  const exercise = view.step.kind === 'exercise'
  return (
    <div className="grid grid-cols-[3.5rem_1fr_3.5rem] gap-3">
      <Button
        type="button"
        variant="outline"
        className="h-14"
        aria-label={t('back')}
        disabled={!back}
        onClick={() => onAct('back')}
      >
        <SkipBack aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-14 text-base"
        onClick={() => onAct(view.paused ? 'resume' : 'pause')}
      >
        {view.paused ? <Play aria-hidden /> : <Pause aria-hidden />}
        {view.paused ? t('resume') : t('pause')}
      </Button>
      <Button
        type="button"
        variant="outline"
        className="h-14"
        aria-label={t('skip')}
        disabled={!exercise}
        onClick={() => onAct('skip')}
      >
        <SkipForward aria-hidden />
      </Button>
    </div>
  )
}
