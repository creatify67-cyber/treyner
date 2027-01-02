import { redirect } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Agree } from '@/components/auth/agree'
import { getPathname, Link } from '@/i18n/navigation'
import { titled } from '@/i18n/title'
import { getAccount } from '@/lib/auth/current-user'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { neverAgreed } from '@/lib/privacy/new-account'
import { textParams } from '@/lib/search-params'

export const generateMetadata = titled('Welcome.title')

export const instant = false

/** The one question after the first sign-in, and again when the privacy policy changed. Nothing else opens before it. */
export default async function WelcomePage({ searchParams }: PageProps<'/[locale]/welcome'>) {
  const [params, account, locale] = await Promise.all([searchParams, getAccount(), getLocale()])
  const next = safeNextPath(textParams(params).next)
  if (!account) redirect(getPathname({ href: { pathname: '/sign-in', query: { next } }, locale }))
  if (account.agreed) redirect(next)
  const [t, privacy, fresh] = await Promise.all([getTranslations('Welcome'), getTranslations('Privacy'), neverAgreed(account)])

  return (
    <>
      <h1 className="text-3xl font-bold">{t(fresh ? 'title' : 'titleAgain')}</h1>
      {!fresh && <p>{t('changed')}</p>}
      <p className="text-lg">
        {privacy.rich('agree', {
          link: (words) => (
            <Link href="/privacy" target="_blank" className="text-primary underline underline-offset-4">
              {words}
            </Link>
          ),
        })}
      </p>
      <Agree fresh={fresh} next={next} />
      <p className="text-sm text-muted-foreground">{t(fresh ? 'declineNote' : 'laterNote')}</p>
    </>
  )
}
