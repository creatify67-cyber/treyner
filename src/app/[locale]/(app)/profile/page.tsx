import { useTranslations } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { DeleteAccount } from '@/components/auth/delete-account'
import { AccountLinks } from '@/components/auth/account-links'
import { WaysIn } from '@/components/auth/ways-in'
import { ConnectedApps } from '@/components/connected-apps'
import { InstallHelp } from '@/components/install'
import { LanguageSwitcher } from '@/components/language-switcher'
import { ProfileAnswers } from '@/components/profile-answers'
import { ThemeToggle } from '@/components/theme-toggle'
import { Link } from '@/i18n/navigation'
import { getCurrentUser } from '@/lib/auth/current-user'
import { hasTrainingCode, listApps } from '@/lib/connect/apps'
import { GUEST } from '@/lib/logs/types'
import { getAnswers } from '@/lib/plans/user-queries'
import { textParams } from '@/lib/search-params'
import { supabaseConfig } from '@/lib/supabase/config'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Profile.title')

export default function ProfilePage({ searchParams }: PageProps<'/[locale]/profile'>) {
  const t = useTranslations('Profile')
  const credits = useTranslations('Credits')
  const privacy = useTranslations('Privacy')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-6">
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{t('account')}</h2>
        <Suspense fallback={<div className="min-h-11" />}>
          <AccountLinks />
        </Suspense>
      </section>
      <Suspense>
        <SignIns searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<div className="min-h-48" />}>
        <Answers />
      </Suspense>
      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">{t('settings')}</h2>
        <div className="grid grid-cols-2 gap-3">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
      </section>
      <InstallHelp />
      <Suspense>
        <Leave title={privacy('delete')} />
      </Suspense>
      <div className="flex flex-wrap gap-x-6">
        <Link href="/privacy" className={smallLink}>
          {privacy('title')}
        </Link>
        <Link href="/credits" className={smallLink}>
          {credits('title')}
        </Link>
      </div>
    </main>
  )
}

const smallLink = 'flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4'

async function SignIns({ searchParams }: Pick<PageProps<'/[locale]/profile'>, 'searchParams'>) {
  const user = supabaseConfig() ? await getCurrentUser() : null
  if (!user) return null
  const [t, apps, code, params] = await Promise.all([getTranslations('Apps'), listApps(), hasTrainingCode(user.id), searchParams])
  return (
    <>
      <WaysIn user={user} result={textParams(params).ways} />
      {(apps.length > 0 || code) && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t('title')}</h2>
          <ConnectedApps apps={apps} code={code} />
        </section>
      )}
    </>
  )
}

async function Leave({ title }: { title: string }) {
  const user = supabaseConfig() ? await getCurrentUser() : null
  return (
    user && (
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold">{title}</h2>
        <DeleteAccount owner={user.id} />
      </section>
    )
  )
}

async function Answers() {
  const user = supabaseConfig() ? await getCurrentUser() : null
  return <ProfileAnswers key={user?.id ?? GUEST} owner={user?.id ?? GUEST} answers={user ? await getAnswers() : null} />
}
