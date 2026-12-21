'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import { signOut } from '@/lib/auth/actions'
import { openAs } from '@/lib/offline/worker'

function Submit() {
  const t = useTranslations('Account')
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="outline" disabled={pending} className="h-11 px-4 text-base">
      {pending ? t('wait') : t('signOut')}
    </Button>
  )
}

export function SignOutButton() {
  const locale = useLocale()

  return (
    <form
      action={async (form) => {
        // A full reload, so no page from this account stays in the browser's memory.
        await openAs(await signOut(form))
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      <Submit />
    </form>
  )
}
