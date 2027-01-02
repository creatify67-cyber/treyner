import { getLocale, getTranslations } from 'next-intl/server'
import { Authenticators } from '@/components/auth/authenticators'
import { getPathname, Link } from '@/i18n/navigation'
import { requireStaffAccount } from '@/lib/auth/require-role'
import { safeNextPath } from '@/lib/auth/safe-next-path'
import { localDate } from '@/lib/player/local-date'
import { textParams } from '@/lib/search-params'
import { createServerSupabase } from '@/lib/supabase/server'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Security.title')

export const instant = false

export default async function SecurityPage({ searchParams }: PageProps<'/[locale]/security'>) {
  const user = await requireStaffAccount()
  const [t, locale, params, supabase] = await Promise.all([getTranslations('Security'), getLocale(), searchParams, createServerSupabase()])
  const { data } = await supabase.auth.mfa.listFactors()
  const { next } = textParams(params)

  return (
    <>
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <p>{t('intro')}</p>
      {user.code === 'setup' && (
        <p role="alert" className="font-semibold">
          {t('mustAdd')}
        </p>
      )}
      {/* Supabase names the account in the authenticator by its email, and refuses without one. */}
      {!user.email ? (
        <>
          <p>{t('needsEmail')}</p>
          <Link href="/profile" className="self-start inline-flex min-h-11 items-center text-primary underline underline-offset-4">
            {t('toProfile')}
          </Link>
        </>
      ) : (
      <Authenticators
        list={(data?.totp ?? []).map((factor) => ({ id: factor.id, day: localDate(new Date(factor.created_at), 'Asia/Tashkent') }))}
        next={next ? safeNextPath(next) : getPathname({ href: '/security', locale })}
      />
      )}
      {user.code === 'ok' && (
        <Link href="/admin" className="self-start inline-flex min-h-11 min-w-11 items-center text-primary underline underline-offset-4">
          {t('backToAdmin')}
        </Link>
      )}
    </>
  )
}
