'use client'

import { ChevronLeft, X } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { commonEquipment } from '@/components/admin/equipment'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ListSkeleton } from '@/components/list-skeleton'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { minutesOf } from '@/components/workout-card'
import { useFormat } from '@/i18n/format'
import { Link, useRouter } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { parseMeasure } from '@/lib/body/parse'
import { recordBody } from '@/lib/body/record'
import { mergeBody, newestWeight } from '@/lib/body/rules'
import { bodyOf } from '@/lib/body/store'
import type { BodyEntry, LocalBody } from '@/lib/body/types'
import { usePhone } from '@/lib/logs/use-phone'
import { editedLater } from '@/lib/merge'
import { keepAnswers, startPlan } from '@/lib/plans/follow'
import { currentPlan, mergePlans } from '@/lib/plans/schedule'
import { starterPlan } from '@/lib/plans/starter'
import { answersOf, plansOf } from '@/lib/plans/store'
import type { Answers, LocalAnswers, LocalPlan, SavedAnswers, UserPlan } from '@/lib/plans/types'
import type { PlanWorkout } from '@/lib/plans/workout-info'
import { addDays } from '@/lib/progress/days'
import { useToday } from '@/lib/progress/use-today'
import { goals } from '@/lib/workouts/types'
import { Choices } from './choices'

type Props = { owner: string; answers: SavedAnswers | null; plans: UserPlan[]; body: BodyEntry[]; workouts: PlanWorkout[] }

type Phone = { answers: LocalAnswers | null; plans: LocalPlan[]; body: LocalBody[] }
const nothing: Phone = { answers: null, plans: [], body: [] }
const readPhone = async (owner: string): Promise<Phone> => {
  const [answers, plans, body] = await Promise.all([answersOf(owner), plansOf(owner), bodyOf(owner)])
  return { answers, plans, body }
}

export function Onboarding({ owner, answers, plans, body, workouts }: Props) {
  const today = useToday()
  const { items: phone, reload } = usePhone(owner, readPhone, nothing)
  // Next.js keeps a page that was left, as it was. Coming back starts the questions again, from the newest answers.
  const [fresh, setFresh] = useState(false)
  useEffect(() => {
    let here = true
    void reload().then(() => {
      if (here) setFresh(true)
    })
    return () => {
      here = false
      setFresh(false)
    }
  }, [reload])
  if (today === null || phone === null || !fresh) return <ListSkeleton />
  const last = phone.answers && (!answers || editedLater(phone.answers, answers) > 0) ? phone.answers : answers
  return (
    <Questions
      owner={owner}
      last={last}
      plans={mergePlans(plans, phone.plans)}
      body={mergeBody(body, phone.body)}
      workouts={workouts}
      today={today}
    />
  )
}

const levels = ['beginner', 'intermediate', 'advanced'] as const
const areas = ['upper', 'lower', 'core'] as const
/** What people have at home. */
const homeEquipment = ['dumbbell', 'resistance-band', 'loop-band', 'pull-up-bar', 'kettlebell', 'flat-bench', 'stability-ball'] as const satisfies (typeof commonEquipment)[number][]

type Draft = Omit<Answers, 'goal' | 'level'> & Partial<Pick<Answers, 'goal' | 'level'>>
type Step = 'goal' | 'level' | 'days' | 'focus' | 'equipment' | 'weight' | 'result'

type QuestionsProps = Omit<Props, 'answers'> & { last: SavedAnswers | null; today: string }

function Questions({ owner, last, plans, body, workouts, today }: QuestionsProps) {
  const t = useTranslations('Onboarding')
  const goalNames = useTranslations('Goal')
  const levelNames = useTranslations('Level')
  const areaNames = useTranslations('BodyArea')
  const equipmentNames = useTranslations('Equipment')
  const bodyText = useTranslations('Body')
  const planText = useTranslations('Plans')
  const library = useTranslations('Library')
  const locale = useLocale() as Locale
  const format = useFormat()
  const router = useRouter()
  const question = useId()
  const heading = useRef<HTMLHeadingElement>(null)

  // Asked only while no weight is known, and decided once, so saving it does not change the steps.
  const [steps] = useState<Step[]>(() => [
    'goal', 'level', 'days', 'focus', 'equipment', ...(newestWeight(body) ? [] : (['weight'] as const)), 'result',
  ])
  const [index, setIndex] = useState(0)
  const [draft, setDraft] = useState<Draft>(() => ({
    goal: last?.goal,
    level: last?.level,
    daysPerWeek: last?.daysPerWeek ?? 3,
    focusAreas: last?.focusAreas ?? [],
    equipment: last?.equipment ?? [],
  }))
  const [weight, setWeight] = useState('')
  const [problem, setProblem] = useState<'wrongKg' | 'failed' | null>(null)
  const [saving, setSaving] = useState(false)

  const moved = useRef(false)
  useEffect(() => {
    // The new question is read out. Not on arrival, where the page itself is read.
    if (moved.current) heading.current?.focus()
  }, [index])

  const step = steps[index]
  const total = steps.length - 1
  const go = (by: number) => {
    moved.current = true
    setProblem(null)
    setIndex(index + by)
  }
  const change = (part: Partial<Draft>) => setDraft({ ...draft, ...part })
  const { goal, level } = draft
  const complete: Answers | null = goal && level ? { ...draft, goal, level } : null
  const days = step === 'result' && complete ? starterPlan(complete, workouts) : []
  const byId = new Map(workouts.map((workout) => [workout.id, workout]))

  const finish = async () => {
    if (!complete) return
    setSaving(true)
    const saved = await startPlan(owner, plans, { kind: 'plan', planId: null, titles: {}, days }, today)
    if (!saved) {
      setProblem('failed')
      setSaving(false)
      return
    }
    await keepAnswers(owner, { ...complete, language: locale }, last)
    const weightKg = parseMeasure('weightKg', weight)
    if (typeof weightKg === 'number') {
      const entry = body.find((item) => item.date === today)
      const { waistCm = null, chestCm = null, hipsCm = null, armCm = null, thighCm = null } = entry ?? {}
      await recordBody(owner, { date: today, weightKg, waistCm, chestCm, hipsCm, armCm, thighCm }, body)
    }
    router.push('/')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (step === 'weight' && parseMeasure('weightKg', weight) === 'invalid') return setProblem('wrongKg')
    if (step === 'result') void finish()
    else go(1)
  }
  const answered = step === 'goal' ? goal !== undefined : step === 'level' ? level !== undefined : step !== 'result' || days.length > 0
  const hint = { goal: null, level: null, days: 'daysHint', focus: 'focusHint', equipment: 'equipmentHint', weight: 'weightHint', result: null }[step] as
    | 'daysHint' | 'focusHint' | 'equipmentHint' | 'weightHint' | null

  return (
    <form noValidate onSubmit={submit} className="flex flex-1 flex-col gap-6">
      <div className="flex min-h-11 items-center justify-between">
        {index > 0 ? (
          <Button type="button" variant="ghost" className="-ml-2 h-11 gap-1 px-2 text-base" onClick={() => go(-1)}>
            <ChevronLeft aria-hidden className="size-5" />
            {t('back')}
          </Button>
        ) : (
          <span />
        )}
        <span className="text-sm text-muted-foreground">{step !== 'result' && t('step', { n: index + 1, total })}</span>
        <Link href="/" aria-label={t('close')} className="flex size-11 items-center justify-center rounded-lg hover:bg-muted">
          <X aria-hidden />
        </Link>
      </div>

      <div className="flex flex-col gap-2">
        <h1 id={question} ref={heading} tabIndex={-1} className="text-3xl font-bold outline-none">
          {t(step)}
        </h1>
        {hint && <p className="text-muted-foreground">{t(hint)}</p>}
      </div>

      {step === 'goal' && (
        <>
          <Choices
            single
            question={question}
            options={goals.map((value) => ({ value, label: goalNames(value) }))}
            chosen={goal ? [goal] : []}
            onChange={([value]) => change({ goal: value as Answers['goal'] })}
          />
          <LanguageSwitcher />
        </>
      )}
      {step === 'level' && (
        <Choices
          single
          question={question}
          options={levels.map((value) => ({ value, label: levelNames(value), hint: t(value) }))}
          chosen={level ? [level] : []}
          onChange={([value]) => change({ level: value as Answers['level'] })}
        />
      )}
      {step === 'days' && (
        <Choices
          single
          row
          question={question}
          options={[1, 2, 3, 4, 5, 6, 7].map((value) => ({ value: String(value), label: String(value) }))}
          chosen={[String(draft.daysPerWeek)]}
          onChange={([value]) => change({ daysPerWeek: Number(value) })}
        />
      )}
      {step === 'focus' && (
        <Choices
          question={question}
          options={areas.map((value) => ({ value, label: areaNames(value) }))}
          chosen={draft.focusAreas}
          onChange={(chosen) => change({ focusAreas: chosen as Answers['focusAreas'] })}
        />
      )}
      {step === 'equipment' && (
        <Choices
          question={question}
          options={homeEquipment.map((value) => ({ value, label: equipmentNames(value) }))}
          chosen={draft.equipment}
          onChange={(equipment) => change({ equipment })}
        />
      )}
      {step === 'weight' && (
        <TextField
          label={bodyText('labelKg', { name: bodyText('weightKg') })}
          inputMode="decimal"
          autoComplete="off"
          value={weight}
          error={problem === 'wrongKg' ? bodyText('wrongKg') : undefined}
          onChange={(event) => {
            setWeight(event.target.value)
            setProblem(null)
          }}
        />
      )}
      {step === 'result' &&
        (days.length === 0 ? (
          <p>{t('nothingFits')}</p>
        ) : (
          <>
            <p>{t('resultText', { count: days.filter((day) => day !== null).length })}</p>
            <ul aria-labelledby={question} className="flex flex-col">
              {days.slice(0, 7).map((id, day) => {
                const workout = id === null ? null : byId.get(id)
                return (
                  <li key={day} className="flex min-h-12 items-center gap-3 border-b py-2">
                    <span className="w-14 shrink-0 text-muted-foreground">{format.day(addDays(today, day), 'weekday')}</span>
                    {workout ? (
                      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                        <span className="font-semibold">{workout.title}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">
                          {library('minutes', { minutes: minutesOf(workout.duration_seconds) })}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{planText('rest')}</span>
                    )}
                  </li>
                )
              })}
            </ul>
            {currentPlan(plans, 'plan', today) && <p className="text-muted-foreground">{planText('replacesPlan')}</p>}
          </>
        ))}

      <div className="sticky bottom-0 mt-auto flex flex-col gap-2 bg-background pt-3 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        {problem === 'failed' && (
          <p role="alert" className="text-destructive">
            {bodyText('failed')}
          </p>
        )}
        <Button type="submit" className="h-14 text-lg font-semibold" disabled={!answered || saving}>
          {step === 'result' ? t('startPlan') : t('next')}
        </Button>
      </div>
    </form>
  )
}
