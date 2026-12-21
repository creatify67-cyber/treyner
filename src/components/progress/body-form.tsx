'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/i18n/format'
import { parseMeasure } from '@/lib/body/parse'
import { bodyFields, type BodyEntry, type BodyField } from '@/lib/body/types'
import { isDay } from '@/lib/progress/days'
import type { DayValues } from './measurements'

type Props = {
  entries: readonly BodyEntry[]
  today: string
  /** The day to edit, when the person chose one from the list. */
  start: string | null
  onSave: (values: DayValues) => Promise<boolean>
}
type Texts = Record<BodyField, string>
type Problem = 'wrongKg' | 'wrongCm'

const lengths = bodyFields.filter((field) => field !== 'weightKg')
const FIRST_DAY = '2000-01-01'

export function BodyForm({ entries, today, start, onSave }: Props) {
  const t = useTranslations('Body')
  const format = useFormat()
  const textsOf = (date: string) => {
    const entry = entries.find((item) => item.date === date)
    return Object.fromEntries(
      bodyFields.map((field) => {
        const value = entry?.[field] ?? null
        return [field, value === null ? '' : format.number(value, { useGrouping: false, maximumFractionDigits: 2 })]
      }),
    ) as Texts
  }
  const [date, setDate] = useState(start ?? today)
  const [texts, setTexts] = useState(() => textsOf(start ?? today))
  /** Fields typed in since they were loaded or saved. */
  const [typed, setTyped] = useState<ReadonlySet<BodyField>>(new Set())
  const [open, setOpen] = useState(() => lengths.some((field) => texts[field] !== ''))
  const [problems, setProblems] = useState<Partial<Record<BodyField, Problem>>>({})
  const [message, setMessage] = useState<'saved' | 'failed' | 'nothing' | 'wrongDate' | null>(null)
  const form = useRef<HTMLFormElement>(null)

  // Chosen from the list, which is further down the page.
  useEffect(() => {
    if (start === null) return
    form.current?.scrollIntoView({ block: 'center' })
    form.current?.querySelector<HTMLInputElement>('input[name="weightKg"]')?.focus({ preventScroll: true })
  }, [start])

  const changeDate = (next: string) => {
    setDate(next)
    setMessage(null)
    // The other day's values come in, but never over something just typed.
    const loaded = textsOf(next)
    setTexts((current) => Object.fromEntries(bodyFields.map((field) => [field, typed.has(field) ? current[field] : loaded[field]])) as Texts)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const values = {} as Record<BodyField, number | null>
    const found: typeof problems = {}
    for (const field of bodyFields) {
      const value = parseMeasure(field, texts[field])
      if (value === 'invalid') found[field] = field === 'weightKg' ? 'wrongKg' : 'wrongCm'
      else values[field] = value
    }
    setProblems(found)
    setMessage(null)
    if (Object.keys(found).length > 0) {
      if (lengths.some((field) => found[field])) setOpen(true)
      return
    }
    if (!isDay(date) || date < FIRST_DAY || date > today) return setMessage('wrongDate')
    if (bodyFields.every((field) => values[field] === null)) return setMessage('nothing')
    const saved = await onSave({ date, ...values })
    if (saved) setTyped(new Set())
    setMessage(saved ? 'saved' : 'failed')
  }

  const field = (name: BodyField) => (
    <TextField
      key={name}
      name={name}
      label={t(name === 'weightKg' ? 'labelKg' : 'labelCm', { name: t(name) })}
      inputMode="decimal"
      autoComplete="off"
      value={texts[name]}
      error={problems[name] && t(problems[name])}
      onChange={(event) => {
        const { value } = event.target
        setTexts((current) => ({ ...current, [name]: value }))
        setTyped((current) => new Set([...current, name]))
        setMessage(null)
      }}
    />
  )

  return (
    <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-2 items-start gap-3">
        {field('weightKg')}
        <TextField
          label={t('date')}
          type="date"
          min={FIRST_DAY}
          max={today}
          value={date}
          error={message === 'wrongDate' ? t('wrongDate') : undefined}
          onChange={(event) => changeDate(event.target.value)}
        />
      </div>
      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary className="flex min-h-11 cursor-pointer items-center text-primary underline underline-offset-4">{t('measurements')}</summary>
        <div className="grid grid-cols-2 items-start gap-3 pt-2">{lengths.map(field)}</div>
      </details>
      <Button type="submit" className="h-12 text-base font-semibold">
        {t('save')}
      </Button>
      <p role="status" className={message === 'saved' ? '' : 'text-destructive'}>
        {message !== null && message !== 'wrongDate' && t(message)}
      </p>
    </form>
  )
}
