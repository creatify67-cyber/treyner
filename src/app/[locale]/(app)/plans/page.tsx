import { useTranslations } from 'next-intl'
import { getLocale, getTranslations } from 'next-intl/server'
import { Suspense } from 'react'
import { LibraryTabs } from '@/components/library-tabs'
import { ListSkeleton } from '@/components/list-skeleton'
import { Link } from '@/i18n/navigation'
import type { Locale } from '@/i18n/routing'
import { pickText } from '@/lib/content/filters'
import { listPublicPlans } from '@/lib/content/queries'
import { getSettings } from '@/lib/settings/queries'
import { titled } from '@/i18n/title'

export const generateMetadata = titled('Plans.title')

export default function PlansPage() {
  const t = useTranslations('Plans')
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-6">
      <LibraryTabs current="plans" />
      <h1 className="text-3xl font-bold">{t('title')}</h1>
      <Suspense fallback={<ListSkeleton />}>
        <Plans />
      </Suspense>
    </main>
  )
}

async function Plans() {
  const [published, { flags }, locale, t, levels] = await Promise.all([
    listPublicPlans(),
    getSettings(),
    getLocale() as Promise<Locale>,
    getTranslations('Plans'),
    getTranslations('Level'),
  ])
  const plans = flags.challenges ? published : published.filter((plan) => plan.kind !== 'challenge')
  if (plans.length === 0) return <p>{t('none')}</p>
  return (['challenge', 'plan'] as const).map((kind) => {
    const list = plans.filter((plan) => plan.kind === kind)
    return (
      list.length > 0 && (
        <section key={kind} className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t(kind === 'plan' ? 'plans' : 'challenges')}</h2>
          <ul className="flex flex-col gap-3">
            {list.map((plan) => {
              const text = pickText(plan.texts, locale)
              return (
                <li key={plan.id}>
                  <Link href={`/plans/${plan.slug}`} className="flex flex-col gap-1 rounded-xl border bg-card p-4 hover:bg-muted">
                    <span className="text-lg font-semibold">{text?.title ?? plan.slug}</span>
                    <span className="text-sm text-muted-foreground">
                      {t('about', { days: plan.days.length, workouts: plan.days.filter((day) => day !== null).length })} · {levels(plan.level)}
                    </span>
                    {text?.description && <span>{text.description}</span>}
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      )
    )
  })
}
