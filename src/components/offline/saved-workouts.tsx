'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { savedPages } from '@/lib/offline/worker'

/** What still works without a connection. Plain links: the app's own would first ask the server. */
export function SavedWorkouts() {
  const t = useTranslations('Offline')
  const locale = useLocale()
  const prefix = locale === 'uz' ? '' : `/${locale}`
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof savedPages>> | null>(null)

  useEffect(() => {
    savedPages(prefix).then(setSaved, () => setSaved({ workouts: [], library: false }))
    // This page stands in for the one asked for, so loading again opens that one.
    // The event also comes for a blink of a connection, and while this page is being left; so it looks twice.
    let timer = 0
    const again = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => navigator.onLine && window.location.reload(), 500)
    }
    window.addEventListener('online', again)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('online', again)
    }
  }, [prefix])

  return (
    <>
      <Button type="button" className="h-12 text-base font-semibold" onClick={() => window.location.reload()}>
        {t('retry')}
      </Button>
      {saved && (
        <section className="flex flex-col gap-3">
          <p>{t(saved.workouts.length > 0 ? 'saved' : 'none')}</p>
          <ul className="flex flex-col gap-2">
            {saved.workouts.map(({ path, title }) => (
              <li key={path}>
                <a href={path} className="flex min-h-14 items-center rounded-xl border bg-card px-4 py-2 font-semibold hover:bg-muted">
                  {title}
                </a>
              </li>
            ))}
          </ul>
          {saved.library && (
            <a href={`${prefix}/workouts`} className="flex min-h-11 items-center self-start text-primary underline underline-offset-4">
              {t('library')}
            </a>
          )}
        </section>
      )}
    </>
  )
}
