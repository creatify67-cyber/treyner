import { syncNow } from '@/lib/logs/sync'
import { GUEST } from '@/lib/logs/types'
import { editTime } from '@/lib/merge'
import { savePlans } from './store'
import type { LocalPlan, UserPlan } from './types'
import { uploadPlans } from './user-actions'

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

type Start = Pick<UserPlan, 'kind' | 'planId' | 'titles' | 'days'>

/** Begins a plan today. The one of its kind that was going on ends. */
export function startPlan(owner: string, plans: readonly UserPlan[], start: Start, today: string): Promise<boolean> {
  const now = Date.now()
  const ended = plans
    .filter((plan) => plan.kind === start.kind && plan.endedOn === null)
    .map((plan) => ({ ...plan, endedOn: today, editedAt: editTime(now, plan) }))
  const begun: UserPlan = { ...start, id: crypto.randomUUID(), startDate: today, endedOn: null, editedAt: editTime(now) }
  return keep(owner, [...ended, begun])
}

export const stopPlan = (owner: string, plan: UserPlan, today: string) =>
  keep(owner, [{ ...plan, endedOn: today, editedAt: editTime(Date.now(), plan) }])

export const resumePlan = (owner: string, plan: UserPlan) =>
  keep(owner, [{ ...plan, endedOn: null, editedAt: editTime(Date.now(), plan) }])
