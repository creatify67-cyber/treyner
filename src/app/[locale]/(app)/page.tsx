import { useTranslations } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { AnnouncementBanner } from '@/components/announcement-banner'
import { HomeView } from '@/components/home/home-view'
import { ListSkeleton } from '@/components/list-skeleton'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { listCurrentAnnouncements } from '@/lib/announcements/queries'
import { getCurrentUser } from '@/lib/auth/current-user'
import { listPublicPlans, listPublicWorkouts } from '@/lib/content/queries'
import { listDayLogs } from '@/lib/logs/queries'
import { GUEST } from '@/lib/logs/types'
import { listUserPlans } from '@/lib/plans/user-queries'
import { toPlanWorkout } from '@/lib/plans/workout-info'
import { getSettings } from '@/lib/settings/queries'
import { supabaseConfig } from '@/lib/supabase/config'

export default function HomePage() {
  const t = useTranslations()
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-6">
      <div className="flex min-h-11 items-center justify-between">
        <p className="font-bold text-primary">{t('App.name')}</p>
        <Suspense>
          <SignInLink />
        </Suspense>
      </div>
      <h1 className="text-3xl font-bold">{t('Home.title')}</h1>
      <Suspense>
        <Announcements />
      </Suspense>
      <Suspense fallback={<ListSkeleton />}>
        <Today />
      </Suspense>
    </main>
  )
}

/** For guests. People with an account find theirs under Profile. */
async function SignInLink() {
  if (!supabaseConfig() || (await getCurrentUser())) return null
  const t = await getTranslations('Account')
  return (
    <Link href="/sign-in" className="flex min-h-11 min-w-11 items-center justify-end text-primary underline underline-offset-4">
      {t('signIn')}
    </Link>
  )
}

async function Announcements() {
  return <AnnouncementBanner announcements={await listCurrentAnnouncements()} />
}

async function Today() {
  const [locale, user] = await Promise.all([getLocale() as Promise<Locale>, supabaseConfig() ? getCurrentUser() : null])
  const [workouts, publicPlans, { flags }, logs, plans] = await Promise.all([
    listPublicWorkouts(),
    listPublicPlans(),
    getSettings(),
    user ? listDayLogs() : [],
    user ? listUserPlans() : [],
  ])
  const featured = flags.challenges ? publicPlans.find((plan) => plan.kind === 'challenge' && plan.featured) : undefined
  return (
    <HomeView
      key={user?.id ?? GUEST}
      owner={user?.id ?? GUEST}
      logs={logs}
      plans={plans}
      workouts={workouts.map((workout) => toPlanWorkout(workout, locale))}
      featured={featured ? { id: featured.id, slug: featured.slug, texts: featured.texts } : null}
    />
  )
}
