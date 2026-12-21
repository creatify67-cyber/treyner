import { mergeByEdit } from '@/lib/merge'
import { addDays, daysBetween, weekdayOf } from '@/lib/progress/days'
import type { LocalPlan, PlanKind, UserPlan } from './types'

/** What plans need to know of a finished workout. */
export type PlanLog = { localDate: string; workoutId?: string | null }

/** The account's plans plus this phone's; the newer edit of each wins. */
export const mergePlans = (account: readonly UserPlan[], phone: readonly LocalPlan[]): UserPlan[] =>
  mergeByEdit(account, phone, (plan) => plan.id)

const lastDay = (plan: UserPlan) => addDays(plan.startDate, plan.days.length - 1)
/** How long a finished plan stays on Home, to say so. */
const KEEP_DAYS = 7

/** The one the person follows now: the newest of its kind that was not stopped. */
export function currentPlan(plans: readonly UserPlan[], kind: PlanKind, today: string): UserPlan | null {
  const open = plans.filter((plan) => plan.kind === kind && plan.endedOn === null)
  const newest = open.reduce<UserPlan | null>((top, plan) => (top && Date.parse(top.editedAt) >= Date.parse(plan.editedAt) ? top : plan), null)
  return newest && daysBetween(lastDay(newest), today) < KEEP_DAYS ? newest : null
}

export type DayState = 'done' | 'missed' | 'today' | 'rest' | 'upcoming'

export function planStatus(plan: UserPlan, logs: readonly PlanLog[], today: string) {
  const length = plan.days.length
  // Below zero after a flight west on the first day.
  const index = Math.max(0, daysBetween(plan.startDate, today))
  const finished = new Set(logs.map((log) => `${log.localDate} ${log.workoutId}`))
  const states = plan.days.map((workoutId, day): DayState => {
    if (workoutId === null) return 'rest'
    if (finished.has(`${addDays(plan.startDate, day)} ${workoutId}`)) return 'done'
    return day < index ? 'missed' : day === index ? 'today' : 'upcoming'
  })
  const over = index >= length
  const ahead = plan.days.findIndex((workoutId, day) => day > index && workoutId !== null)
  return {
    day: Math.min(index + 1, length),
    length,
    over,
    states,
    workoutId: over ? null : plan.days[index],
    doneToday: states[index] === 'done',
    doneCount: states.filter((state) => state === 'done').length,
    next: ahead < 0 ? null : { date: addDays(plan.startDate, ahead), workoutId: plan.days[ahead]! },
  }
}

/** Each date a plan covered, and whether it asked for a workout. It covers until it ends, stops, or a newer one of its kind begins. */
function covered(plans: readonly UserPlan[]): Map<string, boolean> {
  const training = new Map<string, boolean>()
  const inOrder = [...plans].sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || Number(a.endedOn === null) - Number(b.endedOn === null) || Date.parse(a.editedAt) - Date.parse(b.editedAt),
  )
  inOrder.forEach((plan, index) => {
    const newer = inOrder.slice(index + 1).find((other) => other.kind === plan.kind)
    plan.days.forEach((workoutId, day) => {
      const date = addDays(plan.startDate, day)
      if ((newer && date >= newer.startDate) || (plan.endedOn !== null && date > plan.endedOn)) return
      training.set(date, workoutId !== null || (training.get(date) ?? false))
    })
  })
  return training
}

/** The dates on which every plan the person followed told them to rest. */
export const restDays = (plans: readonly UserPlan[]): Set<string> =>
  new Set([...covered(plans)].filter(([, training]) => !training).map(([date]) => date))

export type WeekDay = { date: string; state: 'done' | 'planned' | 'missed' | 'rest' | 'none' }

/** This week, Monday to Sunday. Any workout makes a day done. */
export function week(plans: readonly UserPlan[], logs: readonly PlanLog[], today: string): WeekDay[] {
  const training = covered(plans)
  const active = new Set(logs.map((log) => log.localDate))
  const monday = addDays(today, -weekdayOf(today))
  return Array.from({ length: 7 }, (_, offset) => {
    const date = addDays(monday, offset)
    if (active.has(date)) return { date, state: 'done' }
    const asked = training.get(date)
    if (asked === undefined) return { date, state: 'none' }
    if (!asked) return { date, state: 'rest' }
    return { date, state: date < today ? 'missed' : 'planned' }
  })
}
