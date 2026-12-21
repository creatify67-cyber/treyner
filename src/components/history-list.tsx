'use client'

import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { formatClock } from '@/components/player/format'
import { Link, useRouter } from '@/i18n/navigation'
import { logsOf } from '@/lib/logs/store'
import { SYNCED_EVENT, syncNow } from '@/lib/logs/sync'
import { GUEST, type HistoryRow, type LocalLog } from '@/lib/logs/types'

type Props = { owner: string; rows: HistoryRow[] }

/** The account's workouts, plus any on this phone that have not reached it yet. */
export function HistoryList({ owner, rows }: Props) {
  const t = useTranslations('History')
  const player = useTranslations('Player')
  const locale = useLocale()
  const format = useFormatter()
  const router = useRouter()
  const [local, setLocal] = useState<LocalLog[]>([])

  useEffect(() => {
    let live = true
    const read = () => {
      logsOf(owner).then(
        (logs) => {
          if (live) setLocal(logs)
        },
        // Storage can be off, as in some private windows: then only the account's workouts show.
        () => {},
      )
    }
    const changed = () => {
      read()
      router.refresh()
    }
    read()
    if (owner !== GUEST) void syncNow(owner)
    window.addEventListener(SYNCED_EVENT, changed)
    return () => {
      live = false
      window.removeEventListener(SYNCED_EVENT, changed)
    }
  }, [owner, router])

  const known = new Set(rows.map((row) => row.id))
  const items = [
    ...rows.map((row) => ({ ...row, waiting: false })),
    ...local.filter((log) => !known.has(log.id)).map((log) => ({ ...log, waiting: owner !== GUEST && !log.synced })),
  ].sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  // The phone's own day, whatever time zone the server is in.
  const day = (localDate: string) =>
    new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(
      new Date(`${localDate}T12:00:00`),
    )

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
          <Link href="/workouts" className="text-primary underline underline-offset-4">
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
                  {day(item.localDate)} · {formatClock(item.durationSeconds)} ·{' '}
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
