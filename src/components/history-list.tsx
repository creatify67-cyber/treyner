'use client'

import { useTranslations } from 'next-intl'
import { formatClock } from '@/components/player/format'
import { useFormat } from '@/i18n/format'
import { Link } from '@/i18n/navigation'
import { logsOf } from '@/lib/logs/store'
import { GUEST, type HistoryRow, type LocalLog } from '@/lib/logs/types'
import { usePhone } from '@/lib/logs/use-phone'

type Props = { owner: string; rows: HistoryRow[] }
const none: LocalLog[] = []

/** The account's workouts, plus any on this phone that have not reached it yet. */
export function HistoryList({ owner, rows }: Props) {
  const t = useTranslations('History')
  const player = useTranslations('Player')
  const format = useFormat()
  const { items: local } = usePhone(owner, logsOf, none)

  const known = new Set(rows.map((row) => row.id))
  const items = [
    ...rows.map((row) => ({ ...row, waiting: false })),
    ...(local ?? none).filter((log) => !known.has(log.id)).map((log) => ({ ...log, waiting: owner !== GUEST && !log.synced })),
  ].sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  return (
    <div className="flex flex-col gap-4">
      {owner === GUEST && items.length > 0 && (
        <p className="rounded-xl border bg-muted p-3">
          {t('guest')}{' '}
          <Link href="/sign-up?next=/history" className="text-primary underline underline-offset-4">
            {t('signUp')}
          </Link>
        </p>
      )}
      {items.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p>{t('empty')}</p>
          <Link href="/workouts" className="inline-flex min-h-11 min-w-11 items-center text-primary underline underline-offset-4">
            {t('findWorkout')}
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3">
              <div className="min-w-0">
                <p className="font-semibold">{item.title}</p>
                <p className="text-sm text-muted-foreground">
                  {format.day(item.localDate, 'full')} · {formatClock(item.durationSeconds)} ·{' '}
                  {player('kcal', { kcal: format.number(item.kcal, { maximumFractionDigits: 1 }) })}
                </p>
              </div>
              {item.waiting && <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-sm">{t('waiting')}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
