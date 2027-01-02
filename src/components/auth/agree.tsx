'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { Button } from '@/components/ui/button'
import { getPathname } from '@/i18n/navigation'
import { openAs } from '@/lib/offline/worker'
import { agree, decline } from '@/lib/privacy/actions'

export function Agree({ fresh, next }: { fresh: boolean; next: string }) {
  const t = useTranslations('Welcome')
  const problem = useTranslations('AuthProblem')
  const locale = useLocale()
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const answer = (work: () => Promise<boolean>, to: string) =>
    startTransition(async () => {
      if (await work().catch(() => false)) await openAs(to)
      else setFailed(true)
    })

  return (
    <div className="flex flex-col gap-3">
      {failed && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {problem('unknown')}
        </p>
      )}
      <Button type="button" className="h-14 text-lg" disabled={pending} onClick={() => answer(agree, next)}>
        {t('agree')}
      </Button>
      <Button type="button" variant="outline" className="h-12 text-base" disabled={pending} onClick={() => answer(decline, getPathname({ href: '/', locale }))}>
        {t(fresh ? 'decline' : 'later')}
      </Button>
    </div>
  )
}
