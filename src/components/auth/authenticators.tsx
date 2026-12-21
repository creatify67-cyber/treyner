'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { SureButton } from '@/components/sure-button'
import { Button } from '@/components/ui/button'
import { useFormat } from '@/i18n/format'
import { confirmAuthenticator, removeAuthenticator, startAuthenticator } from '@/lib/auth/code-actions'
import { CodeForm } from './code-form'

type Props = {
  list: { id: string; day: string }[]
  /** Where to go after adding one: back to the page that asked for it. */
  next: string
}

type Started = NonNullable<Awaited<ReturnType<typeof startAuthenticator>>>

export function Authenticators({ list, next }: Props) {
  const t = useTranslations('Security')
  const problem = useTranslations('AuthProblem')
  const format = useFormat()
  const [started, setStarted] = useState<Started | null>(null)
  const [failed, setFailed] = useState(false)
  const [pending, start] = useTransition()

  return (
    <div className="flex flex-col gap-6">
      {list.length === 0 ? (
        <p>{t('none')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {list.map(({ id, day }) => (
            <li key={id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4">
              <span>{t('addedOn', { day: format.day(day, 'long') })}</span>
              <SureButton
                label={t('remove')}
                sure={t('removeSure')}
                keep={t('keep')}
                disabled={pending}
                onSure={() =>
                  start(async () => {
                    if (await removeAuthenticator(id).catch(() => false)) window.location.reload()
                    else start(() => setFailed(true))
                  })
                }
              />
            </li>
          ))}
        </ul>
      )}
      {list.length === 1 && !started && <p className="text-muted-foreground">{t('backup')}</p>}
      {failed && (
        <p role="alert" className="text-destructive">
          {problem('unknown')}
        </p>
      )}
      {started ? (
        <section className="flex flex-col gap-4">
          <p>{t('scan')}</p>
          {/* The code is dark on nothing, so it needs a light ground in dark mode too. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture made for this moment, not a file */}
          <img src={started.qr} alt={t('qr')} width={264} height={264} className="self-center rounded-xl bg-white p-3" />
          <p className="text-sm text-muted-foreground">{t('orType')}</p>
          <code data-testid="authenticator-key" className="rounded-lg bg-muted p-3 text-sm break-all select-all">
            {started.secret}
          </code>
          <p>{t('enter')}</p>
          <CodeForm action={confirmAuthenticator} submit={t('confirm')} next={next} id={started.id} />
        </section>
      ) : (
        <Button
          type="button"
          className="h-11 text-base"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const made = await startAuthenticator().catch(() => null)
              start(() => {
                setStarted(made)
                setFailed(!made)
              })
            })
          }
        >
          {t('add')}
        </Button>
      )}
    </div>
  )
}
