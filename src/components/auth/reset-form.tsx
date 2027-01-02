'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useActionState, useEffect, useState } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { giveResetCode, requestPasswordReset, type AuthState } from '@/lib/auth/actions'
import { openAs } from '@/lib/offline/worker'
import { Turnstile } from './turnstile'

const idle: AuthState = { status: 'idle' }

/** First the email, then the six digits sent to it. Works in any browser, also another one than the email app's. */
export function ResetForm() {
  const t = useTranslations('Account')
  const problem = useTranslations('AuthProblem')
  const locale = useLocale()
  const [asked, ask, asking] = useActionState(requestPasswordReset, idle)
  const [given, give, giving] = useActionState(giveResetCode, idle)
  // Somebody who mistyped the email can go back to it.
  const [again, setAgain] = useState<AuthState | null>(null)

  useEffect(() => {
    if (given.status === 'done') void openAs(given.next)
  }, [given])

  const waiting = asked.status === 'sent' && asked !== again
  const state = waiting ? given : asked

  return (
    <>
      <h1 className="text-3xl font-bold">{t('resetTitle')}</h1>
      {state.status === 'problem' && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {problem(state.problem)}
        </p>
      )}
      {waiting ? (
        <form key="code" action={give} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="email" value={asked.email} />
          <p role="status">{t('sentReset', { email: asked.email })}</p>
          <TextField
            label={t('resetCode')}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\s*\d{3}\s?\d{3}\s*"
            maxLength={9}
            autoFocus
            required
          />
          <Button type="submit" disabled={giving || given.status === 'done'} className="h-11 text-base">
            {giving || given.status === 'done' ? t('wait') : t('continue')}
          </Button>
          <Button type="button" variant="link" className="h-11 self-start px-0 text-base" onClick={() => setAgain(asked)}>
            {t('sendAgain')}
          </Button>
        </form>
      ) : (
        <form key="email" action={ask} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <TextField
            label={t('email')}
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={'email' in asked ? asked.email : ''}
            required
          />
          <Turnstile attempt={asked} />
          <Button type="submit" disabled={asking} className="h-11 text-base">
            {asking ? t('wait') : t('sendCode')}
          </Button>
        </form>
      )}
    </>
  )
}
