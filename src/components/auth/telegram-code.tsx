'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useActionState, useEffect } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import type { CodeFormState } from '@/lib/auth/code-actions'
import { openAs } from '@/lib/offline/worker'
import { giveTelegramCode } from '@/lib/telegram/actions'

const idle: CodeFormState = { status: 'idle' }

/** Where the code from the bot goes. */
export function TelegramCode({ next, adding }: { next: string; adding: boolean }) {
  const t = useTranslations('TelegramSignIn')
  const account = useTranslations('Account')
  const problem = useTranslations('AuthProblem')
  const locale = useLocale()
  const [state, run, pending] = useActionState(giveTelegramCode, idle)

  useEffect(() => {
    if (state.status === 'done') void openAs(state.next)
  }, [state])

  const busy = pending || state.status === 'done'
  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      {adding && <input type="hidden" name="adding" value="1" />}
      {state.status === 'problem' && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {problem(state.problem)}
        </p>
      )}
      <TextField label={t('code')} name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\s*\d{3}\s?\d{3}\s*" maxLength={9} required />
      <Button type="submit" disabled={busy} className="h-11 text-base">
        {account(busy ? 'wait' : 'continue')}
      </Button>
    </form>
  )
}
