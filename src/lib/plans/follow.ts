import type { Locale } from '@/i18n/routing'
import { syncNow } from '@/lib/logs/sync'
import { GUEST } from '@/lib/logs/types'
import { editTime } from '@/lib/merge'
import { saveAnswers, savePlans } from './store'
import type { Answers, LocalPlan, PlanKind, SavedAnswers, UserPlan } from './types'
import { uploadAnswers, uploadPlans } from './user-actions'

/** Keeps the plans on the phone and sends them on. False when they could be kept nowhere. */
async function keep(owner: string, plans: UserPlan[]): Promise<boolean> {
  try {
    await savePlans(plans.map((plan): LocalPlan => ({ ...plan, owner, synced: false })))
  } catch {
    // No storage on this phone: send them straight to the account, if there is one.
    const sent = owner === GUEST ? null : await uploadPlans(plans, owner).catch(() => null)
    return sent?.stored.length === plans.length
  }
  if (owner !== GUEST) void syncNow(owner)
  return true
}

const endAll = (plans: readonly UserPlan[], kind: PlanKind, today: string, now: number) =>
  plans.filter((plan) => plan.kind === kind && plan.endedOn === null).map((plan) => ({ ...plan, endedOn: today, editedAt: editTime(now, plan) }))

type Start = Pick<UserPlan, 'kind' | 'planId' | 'titles' | 'days'>

/** Begins a plan today. The one of its kind that was going on ends. */
export function startPlan(owner: string, plans: readonly UserPlan[], start: Start, today: string): Promise<boolean> {
  const now = Date.now()
  const begun: UserPlan = { ...start, id: crypto.randomUUID(), startDate: today, endedOn: null, editedAt: editTime(now) }
  return keep(owner, [...endAll(plans, start.kind, today, now), begun])
}

/** Ends every open plan of a kind: a guest's and the account's can both be open after signing in. */
export const stopPlan = (owner: string, plans: readonly UserPlan[], kind: PlanKind, today: string) =>
  keep(owner, endAll(plans, kind, today, Date.now()))

export const resumePlan = (owner: string, plan: UserPlan) =>
  keep(owner, [{ ...plan, endedOn: null, editedAt: editTime(Date.now(), plan) }])

/** Keeps the onboarding answers. They only make the next time quicker, so failing to is no problem to report. */
export async function keepAnswers(owner: string, answers: Answers & { language: Locale }, replaces: SavedAnswers | null) {
  const saved: SavedAnswers = { ...answers, editedAt: editTime(Date.now(), replaces ?? undefined) }
  try {
    await saveAnswers({ ...saved, owner, synced: false })
  } catch {
    if (owner !== GUEST) await uploadAnswers(saved, owner).catch(() => null)
  }
}
