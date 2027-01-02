'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'
import { SureButton } from '@/components/sure-button'
import { getPathname } from '@/i18n/navigation'
import { openAs } from '@/lib/offline/worker'
import { deleteAccount } from '@/lib/privacy/actions'
import { forgetOnPhone } from '@/lib/privacy/forget-phone'

export function DeleteAccount({ owner }: { owner: string }) {
  const t = useTranslations('Privacy')
  const locale = useLocale()
  const [problem, setProblem] = useState<'staff' | 'failed' | null>(null)
  const [pending, startTransition] = useTransition()

  const remove = () =>
    startTransition(async () => {
      const result = await deleteAccount().catch(() => 'failed' as const)
      if (result !== 'done') return setProblem(result)
      await forgetOnPhone(owner).catch(() => {})
      await openAs(getPathname({ href: '/', locale }))
    })

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">{t('deleteText')}</p>
      {problem && (
        <p role="alert" className="text-destructive">
          {t(problem === 'staff' ? 'deleteStaff' : 'deleteFailed')}
        </p>
      )}
      <SureButton label={t('delete')} sure={t('deleteSure')} keep={t('deleteKeep')} disabled={pending} onSure={remove} />
    </div>
  )
}
