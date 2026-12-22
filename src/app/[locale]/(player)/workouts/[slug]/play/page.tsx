import { notFound } from 'next/navigation'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { Player } from '@/components/player/player'
import type { Locale } from '@/i18n/routing'
import { getCurrentUser } from '@/lib/auth/current-user'
import { newestWeighIn } from '@/lib/body/queries'
import { pickText } from '@/lib/content/filters'
import { getPublicWorkout } from '@/lib/content/queries'
import { GUEST } from '@/lib/logs/types'
import { supabaseConfig } from '@/lib/supabase/config'
import { titleFrom } from '@/i18n/title'

export async function generateMetadata({ params }: PageProps<'/[locale]/workouts/[slug]/play'>) {
  const slug = decodeURIComponent((await params).slug)
  return titleFrom((await getPublicWorkout(slug))?.workout.texts)
}

// The player has its own route group: no navigation bar while working out.
export default function PlayPage({ params }: PageProps<'/[locale]/workouts/[slug]/play'>) {
  return (
    <Suspense fallback={<Loading />}>
      <Play params={params} />
    </Suspense>
  )
}

async function Loading() {
  const t = await getTranslations('Player')
  return (
    <main role="status" className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-4">
      {t('loading')}
    </main>
  )
}

async function Play({ params }: Pick<PageProps<'/[locale]/workouts/[slug]/play'>, 'params'>) {
  const [{ slug }, locale] = await Promise.all([params, getLocale() as Promise<Locale>])
  const [found, user] = await Promise.all([
    getPublicWorkout(decodeURIComponent(slug)),
    supabaseConfig() ? getCurrentUser() : null,
  ])
  if (!found) notFound()
  const { workout, exercises } = found
  // The workout matters more than the exact calories: without this it still plays.
  const weighIn = user ? await newestWeighIn().catch(() => null) : null

  return (
    <Player
      // A fresh player per workout and per person.
      key={`${workout.id}:${user?.id ?? GUEST}`}
      workout={{
        id: workout.id,
        slug: workout.slug,
        title: pickText(workout.texts, locale)?.title ?? workout.slug,
        items: workout.items,
      }}
      exercises={exercises}
      owner={user?.id ?? GUEST}
      weighIn={weighIn}
    />
  )
}
