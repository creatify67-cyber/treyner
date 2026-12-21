'use client'

import { useTranslations } from 'next-intl'
import { useActionState, useEffect } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import type { CodeFormState } from '@/lib/auth/code-actions'

type Props = {
  action: (state: CodeFormState, form: FormData) => Promise<CodeFormState>
  submit: string
  /** Where to go once the code is right. */
  next: string
  /** The authenticator being confirmed, if it is about one. */
  id?: string
}

const idle: CodeFormState = { status: 'idle' }

/** Six digits from an authenticator app. */
export function CodeForm({ action, submit, next, id }: Props) {
  const t = useTranslations('Security')
  const problem = useTranslations('AuthProblem')
  const [state, run, pending] = useActionState(action, idle)

  useEffect(() => {
    if (state.status === 'done') window.location.replace(state.next)
  }, [state])

  return (
    <form action={run} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {id && <input type="hidden" name="id" value={id} />}
      {state.status === 'problem' && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {problem(state.problem)}
        </p>
      )}
      <TextField
        label={t('code')}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        // Some apps show the code as "123 456".
        pattern="\s*\d{3}\s?\d{3}\s*"
        maxLength={9}
        required
      />
      <Button type="submit" disabled={pending || state.status === 'done'} className="h-11 text-base">
        {submit}
      </Button>
    </form>
  )
}
