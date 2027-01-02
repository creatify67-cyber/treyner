'use client'

import { useTranslations } from 'next-intl'
import { useState, type ReactNode } from 'react'
import { buttonVariants, Button } from '@/components/ui/button'
import { outsideAddress } from '@/lib/auth/in-app'
import { cn } from '@/lib/utils'
import { useInApp } from './use-in-app'

/** Google refuses to work inside other apps, so there the way to the phone's own browser takes its place. */
export function GoogleOr({ children }: { children: ReactNode }) {
  const t = useTranslations('SignIn')
  const phone = useInApp()
  const [copied, setCopied] = useState<boolean | null>(null)
  if (!phone) return children

  const address = window.location.href
  const outside = outsideAddress(address, phone)
  return (
    <div data-testid="open-outside" className="flex flex-col gap-3 rounded-xl border p-4">
      <p className="text-sm">{t('googleInApp')}</p>
      {outside && (
        <a href={outside} className={cn(buttonVariants({ variant: 'outline' }), 'h-12 text-base')}>
          {t('openOutside')}
        </a>
      )}
      <Button
        type="button"
        variant="outline"
        className="h-12 text-base"
        onClick={async () => setCopied(await navigator.clipboard.writeText(address).then(() => true, () => false))}
      >
        {copied ? t('copied') : t('copyAddress')}
      </Button>
      {/* Some of these browsers do not let a page copy, so the address is there to be held and copied. */}
      {copied === false && <code className="rounded-lg bg-muted p-3 text-sm break-all select-all">{address}</code>}
    </div>
  )
}
