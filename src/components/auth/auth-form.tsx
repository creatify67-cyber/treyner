'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useSearchParams } from 'next/navigation'
import { useActionState, useEffect } from 'react'
import { TextField } from '@/components/text-field'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { openAs } from '@/lib/offline/worker'
import {
  requestPasswordReset,
  setNewPassword,
  signIn,
  signInWithGoogle,
  signUp,
  type AuthState,
} from '@/lib/auth/actions'

const kinds = {
  'sign-in': { action: signIn, title: 'signIn', submit: 'signIn', email: true, password: 'password' },
  'sign-up': { action: signUp, title: 'signUp', submit: 'create', email: true, password: 'password' },
  forgot: { action: requestPasswordReset, title: 'resetTitle', submit: 'sendLink', email: true, password: null },
  'new-password': { action: setNewPassword, title: 'newPassword', submit: 'save', email: false, password: 'newPassword' },
} as const

const linkStyle = 'text-primary underline underline-offset-4'
const idle: AuthState = { status: 'idle' }
const linkProblems = new Map([
  ['expired', 'linkExpired'],
  ['other-browser', 'linkOtherBrowser'],
  ['disabled', 'linkDisabled'],
] as const)

export function AuthForm({ kind, google = false }: { kind: keyof typeof kinds; google?: boolean }) {
  const t = useTranslations('Account')
  const problem = useTranslations('AuthProblem')
  const privacy = useTranslations('Privacy')
  const locale = useLocale()
  const params = useSearchParams()
  const { action, title, submit, email, password } = kinds[kind]
  const [state, run, pending] = useActionState(action, idle)

  useEffect(() => {
    if (state.status === 'done') void openAs(state.next)
  }, [state])

  const next = params.get('next') ?? ''
  const keepNext = next ? { next } : undefined
  const linkProblem = linkProblems.get(params.get('link') as 'expired')
  const choosing = kind === 'sign-up' || kind === 'new-password'

  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
    </>
  )

  if (state.status === 'sent') {
    return (
      <>
        <h1 className="text-3xl font-bold">{t(title)}</h1>
        <p role="status" data-testid="form-message">
          {t(kind === 'forgot' ? 'sentReset' : 'sentSignUp', { email: state.email })}
        </p>
      </>
    )
  }

  return (
    <>
      <h1 className="text-3xl font-bold">{t(title)}</h1>
      {(state.status === 'problem' || linkProblem) && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {state.status === 'problem' ? problem(state.problem) : linkProblem && t(linkProblem)}
        </p>
      )}
      <form action={run} className="flex flex-col gap-4">
        {hidden}
        {email && (
          <TextField
            label={t('email')}
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={state.status === 'problem' ? state.email : ''}
            required
          />
        )}
        {password && (
          <TextField
            label={t(password)}
            name="password"
            type="password"
            autoComplete={choosing ? 'new-password' : 'current-password'}
            minLength={choosing ? 8 : undefined}
            placeholder={choosing ? t('passwordHint') : undefined}
            required
          />
        )}
        {kind === 'sign-up' && (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="consent" required className="mt-0.5 size-6 shrink-0 accent-primary" />
            <span>
              {privacy.rich('agree', {
                link: (words) => (
                  <Link href="/privacy" target="_blank" className={linkStyle}>
                    {words}
                  </Link>
                ),
              })}
            </span>
          </label>
        )}
        <Button type="submit" disabled={pending || state.status === 'done'} className="h-11 text-base">
          {pending || state.status === 'done' ? t('wait') : t(submit)}
        </Button>
      </form>
      {/* Not on this form: Google would make the account without the consent. See docs/launch.md before switching it on. */}
      {google && kind === 'sign-in' && (
        <form action={signInWithGoogle}>
          {hidden}
          <Button type="submit" variant="outline" className="h-11 w-full text-base">
            {t('google')}
          </Button>
        </form>
      )}
      {kind === 'sign-in' && (
        <div className="flex flex-col gap-1 text-sm">
          <Link href="/forgot-password" className={`${linkStyle} flex min-h-11 items-center self-start`}>
            {t('forgot')}
          </Link>
          <p>
            {t('noAccount')}{' '}
            <Link href={{ pathname: '/sign-up', query: keepNext }} className={linkStyle}>
              {t('signUp')}
            </Link>
          </p>
        </div>
      )}
      {kind === 'sign-up' && (
        <p className="text-sm">
          {t('haveAccount')}{' '}
          <Link href={{ pathname: '/sign-in', query: keepNext }} className={linkStyle}>
            {t('signIn')}
          </Link>
        </p>
      )}
    </>
  )
}
