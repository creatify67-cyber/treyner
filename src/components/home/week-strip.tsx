import { Check, Moon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { useFormat } from '@/i18n/format'
import type { WeekDay } from '@/lib/plans/schedule'
import { cn } from '@/lib/utils'

const looks: Record<WeekDay['state'], string> = {
  done: 'bg-primary text-primary-foreground',
  planned: 'border-2 border-primary',
  missed: 'border-2 border-dashed border-input',
  rest: 'bg-muted text-muted-foreground',
  none: 'border',
}

/** Monday to Sunday at a glance. Each day is also said in words. */
export function WeekStrip({ days, today }: { days: WeekDay[]; today: string }) {
  const t = useTranslations('Home')
  const states = useTranslations('DayState')
  const format = useFormat()
  const heading = useId()
  return (
    <section className="flex flex-col gap-2">
      <h2 id={heading} className="sr-only">
        {t('week')}
      </h2>
      <ul aria-labelledby={heading} className="grid grid-cols-7 gap-1">
        {days.map(({ date, state }) => (
          <li key={date} data-date={date} className="flex flex-col items-center gap-1">
            <span aria-hidden className={cn('text-xs', date === today ? 'font-bold' : 'text-muted-foreground')}>
              {format.day(date, 'weekday')}
            </span>
            <span
              aria-hidden
              className={cn('flex size-9 items-center justify-center rounded-full', looks[state], date === today && 'ring-2 ring-ring ring-offset-2 ring-offset-background')}
            >
              {state === 'done' && <Check className="size-5" />}
              {state === 'rest' && <Moon className="size-4" />}
            </span>
            <span className="sr-only">{t('weekDay', { day: format.day(date, 'full'), state: states(state) })}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
