import { getTranslations } from 'next-intl/server'
import { AuthForm } from '@/components/auth/auth-form'
import { MethodButtons } from '@/components/auth/method-buttons'
import { titled } from '@/i18n/title'
import { signInWith } from '@/lib/auth/actions'
import { methods } from '@/lib/auth/methods'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { textParams } from '@/lib/search-params'
import { getSettings } from '@/lib/settings/queries'

export const generateMetadata = titled('Account.signIn')

export const instant = false

const problems = {
  expired: 'linkExpired',
  'other-browser': 'linkOtherBrowser',
  disabled: 'linkDisabled',
  cancelled: 'linkCancelled',
  failed: 'linkFailed',
} as const

export default async function SignInPage({ searchParams }: PageProps<'/[locale]/sign-in'>) {
  const [t, account, { flags }, params] = await Promise.all([getTranslations('SignIn'), getTranslations('Account'), getSettings(), searchParams])
  const { link = '', next } = textParams(params)
  const problem = Object.hasOwn(problems, link) ? problems[link as keyof typeof problems] : null
  const on = methods.filter((method) => flags[method])

  return (
    <>
      <h1 className="text-3xl font-bold">{account('signIn')}</h1>
      {problem && (
        <p role="alert" data-testid="form-message" className="text-destructive">
          {account(problem)}
        </p>
      )}
      {on.length > 0 && (
        <>
          <p>{t('intro')}</p>
          <div className="flex flex-col gap-3">
            <MethodButtons methods={on} action={signInWith} next={next ? safeNextPath(next) : ''} />
          </div>
          <div className="flex flex-col gap-1 border-t pt-6">
            <h2 className="text-lg font-semibold">{t('withEmail')}</h2>
            {!flags.emailSignUp && <p className="text-sm text-muted-foreground">{t('emailNote')}</p>}
          </div>
        </>
      )}
      <AuthForm kind="sign-in" titled signUpOpen={flags.emailSignUp} />
    </>
  )
}
