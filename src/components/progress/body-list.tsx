'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/i18n/format'
import type { ShownBody } from '@/lib/body/rules'
import { bodyFields, type BodyEntry } from '@/lib/body/types'

type Props = { entries: ShownBody[]; onEdit: (date: string) => void; onRemove: (entry: BodyEntry) => void }

const FIRST = 10

/** Every entry as text, newest first. */
export function BodyList({ entries, onEdit, onRemove }: Props) {
  const t = useTranslations('Body')
  const history = useTranslations('History')
  const format = useFormat()
  const heading = useId()
  const [all, setAll] = useState(false)

  return (
    <section className="flex flex-col gap-2">
      <h2 id={heading} className="text-xl font-semibold">
        {t('entries')}
      </h2>
      {entries.length === 0 && <p>{t('empty')}</p>}
      <ul aria-labelledby={heading} className="flex flex-col">
        {(all ? entries : entries.slice(0, FIRST)).map((entry) => {
          const day = format.day(entry.date, 'long')
          return (
            <li key={entry.date} className="flex items-center gap-1 border-b py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted-foreground">{day}</p>
                <p className="flex flex-wrap gap-x-4">
                  {bodyFields.map((field) => {
                    const value = entry[field]
                    if (value === null) return null
                    return field === 'weightKg' ? (
                      <span key={field} className="font-semibold">
                        {t('kg', { value: format.number(value) })}
                      </span>
                    ) : (
                      <span key={field}>
                        {t(field)}: {t('cm', { value: format.number(value) })}
                      </span>
                    )
                  })}
                </p>
                {entry.waiting && <p className="text-sm text-muted-foreground">{history('waiting')}</p>}
              </div>
              <Button type="button" variant="ghost" className="size-11" aria-label={t('editDay', { day })} onClick={() => onEdit(entry.date)}>
                <Pencil aria-hidden />
              </Button>
              <Button type="button" variant="ghost" className="size-11" aria-label={t('removeDay', { day })} onClick={() => onRemove(entry)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          )
        })}
      </ul>
      {!all && entries.length > FIRST && (
        <Button type="button" variant="outline" className="h-11 text-base" onClick={() => setAll(true)}>
          {t('showAll', { count: entries.length })}
        </Button>
      )}
    </section>
  )
}
