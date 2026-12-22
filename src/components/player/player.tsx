'use client'

import { Volume2, VolumeX, X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { preload } from 'react-dom'
import { LearnCard } from '@/components/learn-card'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { mergeBody, newestWeight } from '@/lib/body/rules'
import { bodyOf } from '@/lib/body/store'
import type { BodyEntry } from '@/lib/body/types'
import { pickText } from '@/lib/content/filters'
import type { PublicExercise, PublicWorkoutItem } from '@/lib/content/types'
import { artUrl } from '@/lib/exercises/art'
import { markSeen, seenExercises } from '@/lib/logs/store'
import { createBeeper } from '@/lib/player/beeper'
import { beepsDue, view, type PlayerItem, type PlayerView } from '@/lib/player/machine'
import { empty, update } from '@/lib/player/model'
import { useSound } from '@/lib/player/sound-setting'
import { keepScreenOn } from '@/lib/player/wake-lock'
import { workoutDuration } from '@/lib/workouts/duration'
import { Finish } from './finish'
import { Sheet } from './sheet'
import { ExerciseStep, WaitStep } from './steps'

export type PlayerWorkout = { id: string; slug: string; title: string; items: PublicWorkoutItem[] }
type Props = {
  workout: PlayerWorkout
  exercises: PublicExercise[]
  owner: string
  /** The account's newest weight; this phone may have a newer one. */
  weighIn: BodyEntry | null
}

const TICK_MS = 250

export function Player({ workout, exercises, owner, weighIn }: Props) {
  const t = useTranslations('Player')
  const locale = useLocale() as Locale
  const router = useRouter()
  const [sound, setSound] = useSound()
  const [model, dispatch] = useReducer(update, empty)
  const [seen, setSeen] = useState<Set<string> | null>(null)
  const [weightKg, setWeightKg] = useState<number | null>(null)
  const [leaving, setLeaving] = useState<{ resume: boolean } | null>(null)
  const beeper = useRef<ReturnType<typeof createBeeper> | null>(null)
  const known = useRef<ReadonlySet<string>>(new Set())
  const left = useRef(false)

  const items = useMemo<PlayerItem[]>(
    () =>
      workout.items.map((item, index) => ({
        exerciseId: item.exercise_id,
        reps: item.reps,
        seconds: item.seconds,
        restSeconds: item.rest_seconds,
        met: exercises[index].met,
        tempo: exercises[index].tempo,
      })),
    [workout.items, exercises],
  )

  useEffect(() => {
    let live = true
    // Both are read before the start button works, so the finish screen never waits for them.
    void Promise.all([seenExercises(), bodyOf(owner).catch(() => [])]).then(([found, phone]) => {
      if (!live) return
      setWeightKg(newestWeight(mergeBody(weighIn ? [weighIn] : [], phone))?.weightKg ?? null)
      setSeen(found)
    })
    return () => {
      live = false
    }
  }, [owner, weighIn])
  useEffect(() => {
    known.current = seen ?? new Set()
  })

  // Every picture loads up front, so the next figure is ready when its turn comes.
  for (const exercise of exercises) {
    for (const frame of exercise.art_frames) {
      preload(artUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '', exercise.art_source, frame), { as: 'image' })
    }
  }

  const { player } = model
  const playing = player !== null && player.finishedAt === null
  const current: PlayerView | null = player && view(player, model.now)

  // The clock: a tick four times a second, and one whenever the tab comes back.
  useEffect(() => {
    if (!playing) return
    const tick = () => dispatch({ type: 'tick', now: Date.now(), seen: known.current })
    const timer = setInterval(tick, TICK_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [playing])

  useEffect(
    () => () => {
      dispatch({ type: 'away', now: Date.now(), left: left.current })
      setLeaving(null)
      left.current = false
    },
    [],
  )

  useEffect(() => (playing ? keepScreenOn() : undefined), [playing])

  useEffect(() => {
    if (!playing) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [playing])

  const before = useRef<PlayerView | null>(null)
  useEffect(() => {
    const was = before.current
    before.current = current
    if (!was || !current || !sound) return
    if (current.finished && !was.finished) beeper.current?.play('finish')
    for (const beep of beepsDue(was, current)) beeper.current?.play(beep)
  })

  const act = (type: 'pause' | 'resume' | 'done' | 'skip' | 'back' | 'addRest') => {
    // Some phones wake the sound after a call only on a tap.
    beeper.current?.unlock()
    dispatch({ type, now: Date.now(), seen: known.current })
  }

  const minutes = Math.max(
    1,
    Math.round(
      workoutDuration(items.map((item) => ({ reps: item.reps, seconds: item.seconds, restSeconds: item.restSeconds, tempo: item.tempo }))) / 60,
    ),
  )
  const soundButton = (
    <IconButton label={t('sound')} pressed={sound} onClick={() => setSound(!sound)}>
      {sound ? <Volume2 aria-hidden /> : <VolumeX aria-hidden />}
    </IconButton>
  )

  if (!player || !current || !model.logId) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <Link
            href={`/workouts/${workout.slug}`}
            aria-label={t('leave')}
            className="flex size-11 items-center justify-center rounded-lg hover:bg-muted"
          >
            <X aria-hidden />
          </Link>
          {soundButton}
        </div>
        <div className="flex flex-1 flex-col justify-center gap-3">
          <h1 className="text-3xl font-bold">{workout.title}</h1>
          <p className="text-muted-foreground">{t('about', { count: items.length, minutes })}</p>
        </div>
        <Button
          type="button"
          className="h-14 text-lg font-semibold"
          disabled={seen === null}
          onClick={() => {
            beeper.current ??= createBeeper()
            beeper.current.unlock()
            dispatch({ type: 'start', now: Date.now(), items, seen: known.current, logId: crypto.randomUUID() })
          }}
        >
          {t('start')}
        </Button>
      </main>
    )
  }

  if (current.finished) {
    return <Finish workout={workout} exercises={exercises} player={player} logId={model.logId} owner={owner} weightKg={weightKg} />
  }

  const learning = model.learning === null ? null : exercises[model.learning]
  const sheetOpen = learning !== null || leaving !== null
  const position = (current.item ?? 0) + 1
  const named = (exercise: PublicExercise) => pickText(exercise.texts, locale)?.name ?? exercise.slug
  // Read out when the step changes; the screen's own headings change with it.
  const announcement =
    current.step.kind === 'exercise'
      ? named(exercises[current.step.item])
      : current.step.kind === 'rest'
        ? t('rest')
        : t('getReady')

  return (
    <>
      <main inert={sheetOpen} className="mx-auto flex min-h-dvh max-w-xl flex-col gap-3 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <div className="flex items-center justify-between">
          <IconButton
            label={t('leave')}
            onClick={() => {
              const resume = !current.paused
              if (resume) act('pause')
              setLeaving({ resume })
            }}
          >
            <X aria-hidden />
          </IconButton>
          <span className="tabular-nums text-muted-foreground">
            <span aria-hidden>{t('progress', { current: position, total: items.length })}</span>
            <span className="sr-only">{t('progressLabel', { current: position, total: items.length })}</span>
          </span>
          {soundButton}
        </div>

        {current.step.kind === 'exercise' ? (
          <ExerciseStep
            key={current.index}
            exercise={exercises[current.step.item]}
            item={items[current.step.item]}
            view={current}
            locale={locale}
            onAct={act}
          />
        ) : (
          <WaitStep view={current} next={current.item === null ? null : exercises[current.item]} locale={locale} onAct={act} />
        )}
      </main>

      {learning && (
        <Sheet
          title={t('learnTitle', { name: named(learning) })}
          actions={
            <Button
              type="button"
              className="h-14 flex-1 text-lg font-semibold"
              onClick={() => {
                void markSeen(learning.id)
                setSeen(new Set([...(seen ?? []), learning.id]))
                dispatch({ type: 'learned', now: Date.now() })
              }}
            >
              {t('gotIt')}
            </Button>
          }
        >
          <LearnCard exercise={learning} locale={locale} />
        </Sheet>
      )}

      {leaving && (
        <Sheet
          title={t('leaveQuestion')}
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                className="h-14 flex-1 text-base"
                onClick={() => {
                  left.current = true
                  router.push(`/workouts/${workout.slug}`)
                }}
              >
                {t('leave')}
              </Button>
              <Button
                type="button"
                className="h-14 flex-1 text-base font-semibold"
                onClick={() => {
                  if (leaving.resume) act('resume')
                  setLeaving(null)
                }}
              >
                {t('keepGoing')}
              </Button>
            </>
          }
        >
          {null}
        </Sheet>
      )}
    </>
  )
}

export function IconButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button type="button" variant="ghost" className="size-11" aria-label={label} aria-pressed={pressed} onClick={onClick}>
      {children}
    </Button>
  )
}

