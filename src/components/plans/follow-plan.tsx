'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Link, useRouter } from '@/i18n/navigation'
import type { PublicPlan } from '@/lib/content/types'
import { startPlan } from '@/lib/plans/follow'
import { currentPlan, planStatus } from '@/lib/plans/schedule'
import type { UserPlan } from '@/lib/plans/types'
import { useFollowing } from '@/lib/plans/use-following'

const noLogs: never[] = []

/** Joins a public plan, or says that the person is already in it. */
export function FollowPlan({ owner, plan, plans: account }: { owner: string; plan: PublicPlan; plans: UserPlan[] }) {
  const t = useTranslations('Plans')
  const body = useTranslations('Body')
  const home = useTranslations('Home')
  const router = useRouter()
  const following = useFollowing(owner, { logs: noLogs, plans: account })
  const [state, setState] = useState<'idle' | 'saving' | 'failed'>('idle')
  if (!following) return <div className="h-14" />

  const { today, plans } = following
  const current = currentPlan(plans, plan.kind, today)
  const status = current && planStatus(current, [], today)
  if (current?.planId === plan.id && status && !status.over) {
    return (
      <div className="flex flex-col items-start rounded-xl border bg-muted p-3">
        <p>{t('following', { day: status.day, length: status.length })}</p>
        <Link href="/my-plan" className="flex min-h-11 items-center text-primary underline underline-offset-4">
          {home('whole')}
        </Link>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {status && !status.over && <p className="text-muted-foreground">{t(plan.kind === 'plan' ? 'replacesPlan' : 'replacesChallenge')}</p>}
      <Button
        type="button"
        className="h-14 text-lg font-semibold"
        disabled={state === 'saving'}
        onClick={async () => {
          setState('saving')
          const titles = Object.fromEntries(Object.entries(plan.texts).map(([language, text]) => [language, text.title]))
          const saved = await startPlan(owner, plans, { kind: plan.kind, planId: plan.id, titles, days: plan.days }, today)
          if (saved) router.push('/')
          setState(saved ? 'idle' : 'failed')
        }}
      >
        {t('startToday')}
      </Button>
      {state === 'failed' && (
        <p role="alert" className="text-destructive">
          {body('failed')}
        </p>
      )}
    </div>
  )
}
