'use client'

import { Share, SquarePlus, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId } from 'react'
import { Button } from '@/components/ui/button'
import type { InstallWay } from '@/lib/install/rules'
import { askToInstall, closeInstall, useInstallClosed, useInstallWay } from '@/lib/install/use-install'

/** One tap where the browser allows it, otherwise what to tap in this browser. */
function How({ way }: { way: Exclude<InstallWay, 'installed'> }) {
  const t = useTranslations('Install')
  if (way === 'button') {
    return (
      <Button type="button" className="h-12 text-base font-semibold" onClick={() => void askToInstall()}>
        {t('install')}
      </Button>
    )
  }
  if (way !== 'iphone') return <p>{t(way === 'menu' ? 'menu' : 'inApp')}</p>
  return (
    <>
      <ol className="flex list-inside list-decimal flex-col gap-2">
        <li>
          {t('iphoneShare')} <Share aria-hidden className="inline size-5 align-text-bottom text-primary" />
        </li>
        <li>
          {t('iphoneAdd')} <SquarePlus aria-hidden className="inline size-5 align-text-bottom text-primary" />
        </li>
        <li>{t('iphoneConfirm')}</li>
      </ol>
      <p className="text-sm text-muted-foreground">{t('iphoneSignIn')}</p>
    </>
  )
}

/** On Home, for somebody who has finished a workout. Closed once, it stays closed. */
export function InstallCard() {
  const t = useTranslations('Install')
  const title = useId()
  const way = useInstallWay()
  const closed = useInstallClosed()
  if (closed || (way !== 'button' && way !== 'iphone')) return null
  return (
    <section aria-labelledby={title} className="flex flex-col gap-3 rounded-2xl border bg-card p-4">
      <div className="flex items-start justify-between gap-2">
        <h2 id={title} className="text-lg font-semibold">
          {t('cardTitle')}
        </h2>
        <button
          type="button"
          aria-label={t('close')}
          onClick={closeInstall}
          className="-mt-2 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <p>{t('why')}</p>
      <How way={way} />
    </section>
  )
}

/** On Profile, always there until the app is installed. */
export function InstallHelp() {
  const t = useTranslations('Install')
  const title = useId()
  const way = useInstallWay()
  if (way === null || way === 'installed') return null
  return (
    <section aria-labelledby={title} className="flex flex-col gap-3">
      <h2 id={title} className="text-xl font-semibold">
        {t('title')}
      </h2>
      <p>{t('why')}</p>
      <How way={way} />
    </section>
  )
}
