'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { SureButton } from '@/components/sure-button'
import { disconnectApp, endTrainingLink, setSharing } from '@/lib/connect/actions'
import type { ConnectedApp } from '@/lib/connect/apps'

/** Apps signed in to with Treyner: what each sees, and how to end it. */
export function ConnectedApps({ apps, code }: { apps: ConnectedApp[]; code: boolean }) {
  const t = useTranslations('Apps')
  const [list, setList] = useState(apps)
  const [byCode, setByCode] = useState(code)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const change = (work: () => Promise<boolean>, done: () => void, undo = () => {}) =>
    startTransition(async () => {
      const worked = await work().catch(() => false)
      startTransition(() => {
        setFailed(!worked)
        if (worked) done()
        else undo()
      })
    })

  if (list.length === 0 && !byCode) return <p>{t('ended')}</p>
  const card = 'flex flex-col items-start gap-3 rounded-xl border bg-card p-4'
  return (
    <>
      {failed && (
        <p role="alert" className="text-destructive">
          {t('failed')}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {list.map(({ id, name, sharing }) => (
          <li key={id} data-testid="connected-app" className={card}>
            <span className="font-medium">{name}</span>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-6 accent-primary"
                checked={sharing}
                disabled={pending}
                onChange={(event) => {
                  const wanted = event.target.checked
                  const show = (sharing: boolean) => setList((now) => now.map((app) => (app.id === id ? { ...app, sharing } : app)))
                  // Answers the finger at once, and goes back if it could not be stored.
                  show(wanted)
                  change(() => setSharing(id, wanted), () => {}, () => show(!wanted))
                }}
              />
              {t('share')}
            </label>
            <p className="text-sm text-muted-foreground">{t('shareNote')}</p>
            <SureButton
              label={t('disconnect')}
              sure={t('disconnectSure')}
              keep={t('keep')}
              disabled={pending}
              onSure={() => change(() => disconnectApp(id), () => setList((now) => now.filter((app) => app.id !== id)))}
            />
          </li>
        ))}
        {byCode && (
          <li data-testid="connected-by-code" className={card}>
            <span className="font-medium">Three Stops</span>
            <p className="text-sm text-muted-foreground">{t('byCode')}</p>
            <SureButton
              label={t('disconnect')}
              sure={t('disconnectSure')}
              keep={t('keep')}
              disabled={pending}
              onSure={() => change(endTrainingLink, () => setByCode(false))}
            />
          </li>
        )}
      </ul>
    </>
  )
}
