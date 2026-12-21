import { logsOf } from '@/lib/logs/store'
import type { LocalLog } from '@/lib/logs/types'
import { usePhone } from '@/lib/logs/use-phone'
import type { DayLog } from '@/lib/progress/stats'
import { useToday } from '@/lib/progress/use-today'
import { mergePlans } from './schedule'
import { plansOf } from './store'
import type { LocalPlan, UserPlan } from './types'

type Phone = { logs: LocalLog[]; plans: LocalPlan[] }
const nothing: Phone = { logs: [], plans: [] }
const readPhone = async (owner: string): Promise<Phone> => {
  const [logs, plans] = await Promise.all([logsOf(owner), plansOf(owner)])
  return { logs, plans }
}

/** The plans a person follows and their finished workouts, from the account and this phone together. Null until known. */
export function useFollowing(owner: string, account: { logs: DayLog[]; plans: UserPlan[] }) {
  const today = useToday()
  const { items: phone, reload } = usePhone(owner, readPhone, nothing)
  if (today === null || phone === null) return null
  const known = new Set(account.logs.map((log) => log.id))
  return {
    today,
    reload,
    plans: mergePlans(account.plans, phone.plans),
    logs: [...account.logs, ...phone.logs.filter((log) => !known.has(log.id))] as DayLog[],
  }
}
