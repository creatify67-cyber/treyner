'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useTransition } from 'react'
import { SureButton } from '@/components/sure-button'
import { removeWay } from '@/lib/auth/actions'
import type { Method } from '@/lib/auth/methods'

export function RemoveWay({ method }: { method: Method }) {
  const t = useTranslations('SignIn')
  const locale = useLocale()
  const [pending, startTransition] = useTransition()
  return (
    <SureButton
      label={t('remove')}
      sure={t('removeSure')}
      keep={t('keep')}
      disabled={pending}
      onSure={() =>
        startTransition(async () => {
          const form = new FormData()
          form.set('method', method)
          form.set('locale', locale)
          await removeWay(form)
        })
      }
    />
  )
}
