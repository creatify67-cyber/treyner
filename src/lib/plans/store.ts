import { GUEST } from '@/lib/logs/types'
import { editedLater } from '@/lib/merge'
import { phoneDb } from '@/lib/phone-db'
import type { LocalAnswers, LocalPlan } from './types'

export async function savePlans(plans: LocalPlan[]) {
  const transaction = (await phoneDb()).transaction('plans', 'readwrite')
  await Promise.all([...plans.map((plan) => transaction.store.put(plan)), transaction.done])
}

export async function plansOf(owner: string): Promise<LocalPlan[]> {
  return (await phoneDb()).getAllFromIndex('plans', 'owner', owner)
}

/** Marks a plan as sent, unless it changed again while it was on its way. */
export async function markPlanSent({ id, editedAt }: LocalPlan) {
  const transaction = (await phoneDb()).transaction('plans', 'readwrite')
  const stored = await transaction.store.get(id)
  if (stored?.editedAt === editedAt) await transaction.store.put({ ...stored, synced: true })
  await transaction.done
}

export async function saveAnswers(answers: LocalAnswers) {
  await (await phoneDb()).put('answers', answers)
}

export async function answersOf(owner: string): Promise<LocalAnswers | null> {
  return (await (await phoneDb()).get('answers', owner)) ?? null
}

export async function markAnswersSent({ owner, editedAt }: LocalAnswers) {
  const transaction = (await phoneDb()).transaction('answers', 'readwrite')
  const stored = await transaction.store.get(owner)
  if (stored?.editedAt === editedAt) await transaction.store.put({ ...stored, synced: true })
  await transaction.done
}

/** Moves a guest's plans and answers on this phone into the account that signed in. */
export async function adoptGuestPlans(owner: string) {
  const transaction = (await phoneDb()).transaction(['plans', 'answers'], 'readwrite')
  const plans = transaction.objectStore('plans')
  for (const plan of await plans.index('owner').getAll(GUEST)) await plans.put({ ...plan, owner, synced: false })
  const answers = transaction.objectStore('answers')
  const guest = await answers.get(GUEST)
  if (guest) {
    const own = await answers.get(owner)
    if (!own || editedLater(guest, own) > 0) await answers.put({ ...guest, owner, synced: false })
    await answers.delete(GUEST)
  }
  await transaction.done
}
