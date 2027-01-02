'use client'

import { useLocale, useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'
import type { Method } from '@/lib/auth/methods'
import { cn } from '@/lib/utils'
import { GoogleIcon, TelegramIcon } from './brand-icons'
import { GoogleOr } from './google-button'

type Props = {
  methods: Method[]
  /** Signing in, or adding a way in to the account that is open. */
  action: (form: FormData) => Promise<void>
  adding?: boolean
  next?: string
}

function Submit({ variant, big, children }: { variant: 'default' | 'outline'; big: boolean; children: ReactNode }) {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant={variant} disabled={pending} className={cn('w-full gap-3', big ? 'h-14 text-lg' : 'h-12 text-base')}>
      {children}
    </Button>
  )
}

/** Telegram first and biggest, then Google. */
export function MethodButtons({ methods, action, adding = false, next = '' }: Props) {
  const t = useTranslations('SignIn')
  const locale = useLocale()
  const button = (method: Method) => (
    <form key={method} action={action}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="method" value={method} />
      <Submit variant={method === 'telegram' && !adding ? 'default' : 'outline'} big={method === 'telegram' && !adding}>
        {method === 'telegram' ? <TelegramIcon /> : <GoogleIcon />}
        {t(adding ? `${method}Add` : method)}
      </Submit>
    </form>
  )
  return methods.map((method) => (method === 'google' ? <GoogleOr key={method}>{button(method)}</GoogleOr> : button(method)))
}
