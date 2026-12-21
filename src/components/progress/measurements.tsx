'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { ListSkeleton } from '@/components/list-skeleton'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'
import { uploadBody } from '@/lib/body/actions'
import { mergeBody } from '@/lib/body/rules'
import { bodyOf, saveBody } from '@/lib/body/store'
import type { BodyEntry, LocalBody } from '@/lib/body/types'
import { syncNow } from '@/lib/logs/sync'
import { GUEST } from '@/lib/logs/types'
import { usePhone } from '@/lib/logs/use-phone'
import { editTime } from '@/lib/merge'
import { useToday } from '@/lib/progress/use-today'
import { BodyForm } from './body-form'
import { BodyList } from './body-list'
import { WeightChart } from './weight-chart'

export type DayValues = Omit<BodyEntry, 'editedAt'>

const none: LocalBody[] = []
const cleared = (date: string): DayValues => ({
  date,
  weightKg: null,
  waistCm: null,
  chestCm: null,
  hipsCm: null,
  armCm: null,
  thighCm: null,
})

/** Weight and measurements: the chart, the form and the list, from the account and this phone together. */
export function Measurements({ owner, account }: { owner: string; account: BodyEntry[] }) {
  const t = useTranslations('Body')
  const history = useTranslations('History')
  const router = useRouter()
  const today = useToday()
  const { items: phone, reload } = usePhone(owner, bodyOf, none)
  // A new number starts the form afresh on that day.
  const [form, setForm] = useState<{ number: number; date: string | null }>({ number: 0, date: null })
  const [notice, setNotice] = useState<{ removed: DayValues } | 'failed' | null>(null)
  if (today === null || phone === null) return <ListSkeleton />

  // A guest has no account to send to, so nothing of theirs is waiting.
  const entries = mergeBody(account, phone).map((entry) => ({ ...entry, waiting: entry.waiting && owner !== GUEST }))

  const store = async (values: DayValues): Promise<boolean> => {
    const earlier = [...account, ...phone].filter((entry) => entry.date === values.date)
    const replaces = earlier.sort((a, b) => Date.parse(a.editedAt) - Date.parse(b.editedAt)).at(-1)
    const entry = { ...values, editedAt: editTime(Date.now(), replaces) }
    try {
      await saveBody({ ...entry, owner, synced: false })
    } catch {
      // No storage on this phone: send it straight to the account, if there is one.
      const sent = owner === GUEST ? null : await uploadBody([entry], owner).catch(() => null)
      if (!sent?.stored.includes(entry.date)) return false
      router.refresh()
      return true
    }
    await reload()
    if (owner !== GUEST) void syncNow(owner)
    return true
  }

  const remove = async ({ date, weightKg, waistCm, chestCm, hipsCm, armCm, thighCm }: BodyEntry) => {
    const done = await store(cleared(date))
    setNotice(done ? { removed: { date, weightKg, waistCm, chestCm, hipsCm, armCm, thighCm } } : 'failed')
    if (done) setForm(({ number }) => ({ number: number + 1, date: null }))
  }

  return (
    <div className="flex flex-col gap-8">
      {owner === GUEST && entries.length > 0 && (
        <p className="rounded-xl border bg-muted p-3">
          {t('guest')}{' '}
          <Link href="/sign-up?next=/progress/body" className="text-primary underline underline-offset-4">
            {history('signUp')}
          </Link>
        </p>
      )}
      {entries.length > 0 && <WeightChart entries={entries} today={today} />}
      <BodyForm
        key={form.number}
        entries={entries}
        today={today}
        start={form.date}
        onSave={async (values) => {
          setNotice(null)
          return store(values)
        }}
      />
      <div className="flex flex-col gap-3">
        <div role="status">
          {notice === 'failed' && <p className="text-destructive">{t('failed')}</p>}
          {notice !== null && notice !== 'failed' && (
            <p className="flex items-center justify-between gap-3 rounded-xl border bg-muted py-1 pr-1 pl-3">
              {t('removed')}
              <Button
                type="button"
                variant="ghost"
                className="h-11 px-4 text-base text-primary"
                onClick={async () => {
                  const done = await store(notice.removed)
                  setNotice(done ? null : 'failed')
                }}
              >
                {t('undo')}
              </Button>
            </p>
          )}
        </div>
        <BodyList
          entries={entries}
          onEdit={(date) => {
            setNotice(null)
            setForm(({ number }) => ({ number: number + 1, date }))
          }}
          onRemove={remove}
        />
      </div>
    </div>
  )
}
