import { getLocale } from 'next-intl/server'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/auth/auth-form'
import { getPathname } from '@/i18n/navigation'
import { titled } from '@/i18n/title'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { textParams } from '@/lib/search-params'
import { getSettings } from '@/lib/settings/queries'

export const generateMetadata = titled('Account.signUp')

export const instant = false

/** With email. While that is switched off, the first sign-in with Telegram or Google makes the account. */
export default async function SignUpPage({ searchParams }: PageProps<'/[locale]/sign-up'>) {
  if (!(await getSettings()).flags.emailSignUp) {
    const { next } = textParams(await searchParams)
    redirect(getPathname({ href: { pathname: '/sign-in', query: next ? { next: safeNextPath(next) } : undefined }, locale: await getLocale() }))
  }
  return <AuthForm kind="sign-up" />
}
