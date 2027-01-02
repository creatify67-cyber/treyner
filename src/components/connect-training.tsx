'use client'

import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { createTrainingLink, endTrainingLink } from '@/lib/connect/actions'
import { cn } from '@/lib/utils'

/** The only site a code is ever handed to. */
const SITE = 'https://three-stops.focus-system.workers.dev'
const big = 'h-12 px-5 text-base'

export function ConnectTraining({ connected }: { connected: boolean }) {
  const t = useTranslations('Connect')
  const [on, setOn] = useState(connected)
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const allow = () =>
    startTransition(async () => {
      const made = await createTrainingLink().catch(() => null)
      setFailed(!made)
      if (made) {
        setCode(made)
        setOn(true)
      }
    })
  const end = () =>
    startTransition(async () => {
      const done = await endTrainingLink().catch(() => false)
      setFailed(!done)
      if (done) {
        setCode(null)
        setOn(false)
      }
    })

  return (
    <div className="flex flex-col gap-4">
      {failed && (
        <p role="alert" className="text-destructive">
          {t('failed')}
        </p>
      )}
      {code ? (
        <>
          <p role="status">{t('ready')}</p>
          {/* After the # the code stays in the browser: it is not sent to any server on the way. */}
          <a href={`${SITE}/#treyner=${code}`} className={cn(buttonVariants(), big)}>
            {t('open')}
          </a>
          <p className="text-sm text-muted-foreground">{t('orCopy')}</p>
          <code className="rounded-lg bg-muted p-3 text-sm break-all select-all">{code}</code>
          <Button
            type="button"
            variant="outline"
            className={big}
            onClick={async () => setCopied(await navigator.clipboard.writeText(code).then(() => true, () => false))}
          >
            {copied ? t('copied') : t('copy')}
          </Button>
        </>
      ) : (
        <>
          {on && <p>{t('isOn')}</p>}
          <Button type="button" className={big} disabled={pending} onClick={allow}>
            {t(on ? 'again' : 'allow')}
          </Button>
        </>
      )}
      {on && (
        <Button type="button" variant="outline" className={big} disabled={pending} onClick={end}>
          {t('end')}
        </Button>
      )}
    </div>
  )
}
